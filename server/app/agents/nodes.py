"""Node functions for the LangGraph agent workflow."""

from __future__ import annotations

import base64
import logging

from langchain_core.messages import AIMessage, HumanMessage, SystemMessage
from langchain_core.tools import tool

from app.agents.state import (
    AgentState,
    ProductExtraction,
    ProductInfo,
    RecipeAgentState,
    RecipeSuggestionsOutput,
    ScannedBarcodeItem,
)
from app.config import get_genai_client, get_llm

logger = logging.getLogger("uvicorn.error")

SYSTEM_PROMPT = (
    "You are a retail product vision extraction assistant for PantryRecipe. "
    "Examine the provided image of a retail product package (such as a bag of sugar, "
    "flour, or packaged goods), read the packaging text carefully, and extract "
    "the generic product name and the brand/manufacturer name."
)

DEFAULT_IMAGE_MIME_TYPE = "image/jpeg"


def normalize_image_mime_type(mime_type: str | None) -> str:
    """Normalize an image MIME type, defaulting to image/jpeg when unspecified or non-image."""
    if not mime_type:
        return DEFAULT_IMAGE_MIME_TYPE
    cleaned = mime_type.split(";")[0].strip().lower()
    if not cleaned.startswith("image/"):
        return DEFAULT_IMAGE_MIME_TYPE
    return cleaned


def encode_image_data_url(
    image_bytes: bytes,
    mime_type: str | None = DEFAULT_IMAGE_MIME_TYPE,
) -> str:
    """Encode raw binary image bytes into a base64 data URL."""
    if not image_bytes:
        raise ValueError("Image data must not be empty.")

    resolved_mime = normalize_image_mime_type(mime_type)
    encoded = base64.b64encode(image_bytes).decode("utf-8")
    return f"data:{resolved_mime};base64,{encoded}"


def build_image_human_message(
    image_bytes: bytes,
    mime_type: str | None = DEFAULT_IMAGE_MIME_TYPE,
    prompt: str = "Identify and describe this retail product package, extracting its product_name and brand.",
) -> HumanMessage:
    """Create a multimodal HumanMessage containing binary image data and a prompt."""
    data_url = encode_image_data_url(image_bytes, mime_type=mime_type)
    return HumanMessage(
        content=[
            {"type": "text", "text": prompt},
            {"type": "image_url", "image_url": {"url": data_url}},
        ]
    )


def call_gemini_node(state: AgentState) -> dict:
    """Invoke the Gemini LLM with structured output for product extraction."""
    llm = get_llm()
    structured_llm = llm.with_structured_output(ProductExtraction)

    state_messages = list(state.get("messages") or [])
    if not state_messages and state.get("image_bytes"):
        state_messages = [
            build_image_human_message(
                state["image_bytes"],
                mime_type=state.get("mime_type"),
            )
        ]

    messages = [SystemMessage(content=SYSTEM_PROMPT), *state_messages]
    extracted: ProductExtraction = structured_llm.invoke(messages)
    product_info = ProductInfo(
        product_name=extracted.product_name,
        brand=extracted.brand,
    )

    barcode = state.get("barcode")
    logger.info(
        "[ProductAgent] Extracted product info | barcode=%s | product_name=%r | brand=%r",
        barcode,
        product_info.product_name,
        product_info.brand,
    )

    search_query = build_product_search_query(
        product_name=product_info.product_name,
        brand=product_info.brand,
    )

    return {
        "product_info": product_info,
        "search_query": search_query,
        "messages": [AIMessage(content=product_info.model_dump_json(indent=2))],
    }


FOOD_SEARCH_CONTEXT_INSTRUCTION = (
    "Search strictly within the context of food, beverage, grocery, culinary, and pantry products. "
    "Prioritize matching food or edible grocery items over non-food items with similar names."
)


def ensure_food_search_context(query: str) -> str:
    """Ensure a search query includes food/grocery product domain bias."""
    stripped = query.strip()
    if not stripped:
        return FOOD_SEARCH_CONTEXT_INSTRUCTION
    lowered = stripped.lower()
    if "food" in lowered and ("grocery" in lowered or "pantry" in lowered or "culinary" in lowered):
        return stripped
    return f"{stripped}\n\n{FOOD_SEARCH_CONTEXT_INSTRUCTION}"


def build_product_search_query(product_name: str, brand: str) -> str:
    """Build a food-biased search prompt using product_name and brand to extract Canonical & Synonym Tags and Role in Recipes."""
    return (
        f"Search for the food, grocery, or pantry product '{brand} {product_name}' "
        f"(Brand: {brand}, Product Name: {product_name}) in the food and culinary category. "
        f"{FOOD_SEARCH_CONTEXT_INSTRUCTION} "
        "Provide a concise description containing ONLY:\n"
        "1. Canonical & Synonym Tags\n"
        "2. Role in Recipes\n"
        "No more information is needed for the item description."
    )


@tool
def gemini_web_search(query: str) -> str:
    """Perform a grounded web search biased toward food and grocery products using Gemini."""
    client = get_genai_client()
    food_biased_query = ensure_food_search_context(query)
    interaction = client.interactions.create(
        model="gemini-4-hydrogen",
        input=food_biased_query,
        tools=[{"type": "google_search"}],
    )
    return interaction.output_text


def web_search_node(state: AgentState) -> dict:
    """Conduct a grounded Gemini web search biased toward food products for the identified item and log the results."""
    product_info = state.get("product_info")
    barcode = state.get("barcode")

    if product_info is not None:
        product_name = product_info.product_name
        brand = product_info.brand
    else:
        product_name = ""
        brand = ""

    raw_query = state.get("search_query") or build_product_search_query(
        product_name=product_name,
        brand=brand,
    )
    query = ensure_food_search_context(raw_query)

    client = get_genai_client()
    interaction = client.interactions.create(
        model="gemini-4-hydrogen",
        input=query,
        tools=[{"type": "google_search"}],
    )
    result_text: str = interaction.output_text

    logger.info(
        "[ProductWebSearch] Web search results | barcode=%s | product_name=%r | brand=%r | details=%s",
        barcode,
        product_name,
        brand,
        result_text,
    )

    updated_product_info = ProductInfo(
        product_name=product_name,
        brand=brand,
        description=result_text,
        search_result=result_text,
        in_existence=True,
    )

    return {
        "product_info": updated_product_info,
        "search_query": query,
        "search_result": result_text,
        "messages": [AIMessage(content=result_text)],
    }


RECIPE_SYSTEM_PROMPT = (
    "You are an expert culinary chef assistant for PantryRecipe. "
    "You receive a list of pantry products scanned by the user, including their "
    "product titles, brands, and web search details (ingredients, contents, and usage). "
    "If the user provides specific instructions or preferences (for example, 'give me a sweet recipe' "
    "or 'avoid spicy sauces'), you MUST strictly honor those instructions when creating the recipes. "
    "Suggest 3 distinct, practical, and delicious cooking recipes that make primary use of these "
    "available items.\n\n"
    "CRITICAL INGREDIENT NAMING RULE:\n"
    "- In every part of the recipes (title, description, ingredients list, and step-by-step instructions), "
    "DO NOT mention any brand names, manufacturer names, or product packaging/commercial formats "
    "(e.g., do NOT say 'Barilla spaghetti box', 'Heinz ketchup bottle', '16 oz jar of Prego marinara sauce', "
    "'canned', 'boxed', 'bottled', 'packet', or 'bag of Domino sugar').\n"
    "- Refer ONLY to the generic culinary ingredient name and standard cooking quantity "
    "(e.g., '200 g spaghetti', '2 tbsp tomato ketchup', '1 cup marinara sauce', '1/2 cup granulated white sugar').\n\n"
    "Format each of the 3 recipes clearly in Markdown with:\n"
    "1. Recipe Title & Brief Description\n"
    "2. Prep/Cook Time & Servings\n"
    "3. Ingredients (using ONLY generic ingredient names and standard culinary measurements)\n"
    "4. Step-by-Step Cooking Instructions (using ONLY generic ingredient names)"
)


def format_pantry_items_prompt(
    items: list[ScannedBarcodeItem],
    user_instructions: str | None = None,
    language: str | None = None,
) -> str:
    """Format scanned barcode items, optional user instructions, and optional target language into a structured prompt."""
    if not items:
        return "No pantry items were provided."

    lines: list[str] = [
        f"Here are the {len(items)} pantry items from scanned_barcodes.json:"
    ]
    for index, item in enumerate(items, start=1):
        product_name = item.resolved_product_name or "Unknown Product"
        brand = item.resolved_brand or "Unknown Brand"
        search_result = item.resolved_search_result or "No additional web details available."
        lines.append(
            f"\nItem {index}:\n"
            f"- Barcode: {item.data}\n"
            f"- In Existence: {item.in_existence}\n"
            f"- Product Title: {product_name}\n"
            f"- Brand: {brand}\n"
            f"- Product Details / Web Search Result: {search_result}"
        )

    cleaned_instructions = (user_instructions or "").strip()
    if cleaned_instructions:
        lines.append(
            f"\nSpecific User Instructions / Preferences:\n{cleaned_instructions}"
        )
        lines.append(
            "\nBased on these pantry products and strictly following the user's specific instructions above, "
            "please suggest 3 distinct complete cooking recipes. "
            "Remember: NEVER mention brand names or product packaging formats anywhere in the recipes—use ONLY the generic ingredient names."
        )
    else:
        lines.append(
            "\nBased on these pantry products, please suggest 3 distinct complete cooking recipes. "
            "Remember: NEVER mention brand names or product packaging formats anywhere in the recipes—use ONLY the generic ingredient names."
        )

    cleaned_language = (language or "").strip()
    if cleaned_language:
        lines.append(
            f"\nTranslate the final answer (all 3 recipes, including titles, section headers, ingredients, and instructions) to {cleaned_language}."
        )

    return "\n".join(lines)


def prepare_pantry_context_node(state: RecipeAgentState) -> dict:
    """Build the formatted pantry summary prompt and initial HumanMessage from scanned items, optional user instructions, and optional language."""
    items = list(state.get("items") or [])
    user_instructions = state.get("user_instructions")
    language = state.get("language")
    pantry_summary = format_pantry_items_prompt(
        items,
        user_instructions=user_instructions,
        language=language,
    )
    return {
        "pantry_summary": pantry_summary,
        "messages": [HumanMessage(content=pantry_summary)],
    }


def suggest_recipe_node(state: RecipeAgentState) -> dict:
    """Invoke the Gemini LLM to generate 3 distinct cooking recipes based on the scanned pantry items, optional user instructions, and optional language."""
    items = list(state.get("items") or [])
    user_instructions = state.get("user_instructions")
    language = state.get("language")
    if not items:
        fallback = (
            "No products were found in scanned_barcodes.json. "
            "Please scan at least one product before requesting a recipe suggestion."
        )
        return {
            "recipe_suggestion": fallback,
            "recipe_suggestions": [fallback],
            "messages": [AIMessage(content=fallback)],
        }

    llm = get_llm(temperature=0.4)
    structured_llm = llm.with_structured_output(RecipeSuggestionsOutput)
    state_messages = list(state.get("messages") or [])
    if not state_messages:
        pantry_summary = state.get("pantry_summary") or format_pantry_items_prompt(
            items,
            user_instructions=user_instructions,
            language=language,
        )
        state_messages = [HumanMessage(content=pantry_summary)]

    system_content = RECIPE_SYSTEM_PROMPT
    cleaned_language = (language or "").strip()
    if cleaned_language:
        system_content = (
            f"{RECIPE_SYSTEM_PROMPT}\n\n"
            f"Translate the final answer to {cleaned_language}. All recipes must be written completely in {cleaned_language}."
        )

    messages = [SystemMessage(content=system_content), *state_messages]
    structured_response: RecipeSuggestionsOutput = structured_llm.invoke(messages)

    recipes = [
        recipe.strip()
        for recipe in (structured_response.recipes or [])
        if isinstance(recipe, str) and recipe.strip()
    ]

    if not recipes:
        fallback = "Unable to generate recipe suggestions at this time."
        recipes = [fallback]

    primary_recipe = recipes[0]
    combined_log = "\n\n---\n\n".join(
        f"[Recipe {idx}/{len(recipes)}]\n{recipe}"
        for idx, recipe in enumerate(recipes, start=1)
    )

    logger.info(
        "[RecipeAgent] Generated %d recipe suggestions for %d pantry items (user_instructions=%r, language=%r):\n%s",
        len(recipes),
        len(items),
        user_instructions,
        language,
        combined_log,
    )

    return {
        "recipe_suggestion": primary_recipe,
        "recipe_suggestions": recipes,
        "messages": [AIMessage(content=combined_log)],
    }


