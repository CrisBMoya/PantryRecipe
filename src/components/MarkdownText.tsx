import React from 'react';
import { Platform, StyleSheet, Text, TextStyle, View } from 'react-native';

export interface MarkdownTextProps {
  content: string;
  variant?: 'default' | 'compact';
  selectable?: boolean;
}

interface InlineSegment {
  type: 'text' | 'bold' | 'italic' | 'boldItalic' | 'code';
  text: string;
}

type MarkdownBlock =
  | { type: 'heading'; level: 1 | 2 | 3 | 4; text: string }
  | { type: 'paragraph'; text: string }
  | { type: 'unorderedListItem'; indent: number; text: string }
  | { type: 'orderedListItem'; indent: number; marker: string; text: string }
  | { type: 'blockquote'; text: string }
  | { type: 'codeBlock'; code: string }
  | { type: 'hr' };

const NEWLINE = String.fromCharCode(10);
const CARRIAGE_RETURN = String.fromCharCode(13);
const TAB_CHAR = String.fromCharCode(9);

const INLINE_TOKEN_REGEX =
  /(\*\*\*[\s\S]+?\*\*\*|___[\s\S]+?___|\*\*[\s\S]+?\*\*|__[\s\S]+?__|`[^`]+`|\*[^*]+\*|_[^_]+_)/g;

/**
 * Tokenizes a line or paragraph into styled inline segments (bold, italic, bold+italic, inline code, plain text).
 */
export function parseInlineMarkdown(input: string): InlineSegment[] {
  if (!input) {
    return [];
  }

  const segments: InlineSegment[] = [];
  let lastIndex = 0;

  for (const match of input.matchAll(INLINE_TOKEN_REGEX)) {
    const matchIndex = match.index ?? 0;
    if (matchIndex > lastIndex) {
      segments.push({
        type: 'text',
        text: input.slice(lastIndex, matchIndex),
      });
    }

    const token = match[0];
    if (
      (token.startsWith('***') && token.endsWith('***')) ||
      (token.startsWith('___') && token.endsWith('___'))
    ) {
      segments.push({
        type: 'boldItalic',
        text: token.slice(3, -3),
      });
    } else if (
      (token.startsWith('**') && token.endsWith('**')) ||
      (token.startsWith('__') && token.endsWith('__'))
    ) {
      segments.push({
        type: 'bold',
        text: token.slice(2, -2),
      });
    } else if (token.startsWith('`') && token.endsWith('`')) {
      segments.push({
        type: 'code',
        text: token.slice(1, -1),
      });
    } else if (
      (token.startsWith('*') && token.endsWith('*')) ||
      (token.startsWith('_') && token.endsWith('_'))
    ) {
      segments.push({
        type: 'italic',
        text: token.slice(1, -1),
      });
    } else {
      segments.push({
        type: 'text',
        text: token,
      });
    }

    lastIndex = matchIndex + token.length;
  }

  if (lastIndex < input.length) {
    segments.push({
      type: 'text',
      text: input.slice(lastIndex),
    });
  }

  return segments;
}

/**
 * Parses markdown text into structural blocks (headings, lists, blockquotes, code blocks, dividers, paragraphs).
 */
export function parseMarkdownBlocks(markdown: string): MarkdownBlock[] {
  const normalized = markdown
    .split(CARRIAGE_RETURN + NEWLINE)
    .join(NEWLINE)
    .trim();
  if (!normalized) {
    return [];
  }

  const lines = normalized.split(NEWLINE);
  const blocks: MarkdownBlock[] = [];
  let paragraphBuffer: string[] = [];
  let inCodeBlock = false;
  let codeBlockBuffer: string[] = [];

  const flushParagraph = () => {
    if (paragraphBuffer.length > 0) {
      blocks.push({
        type: 'paragraph',
        text: paragraphBuffer.join(NEWLINE),
      });
      paragraphBuffer = [];
    }
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();

    if (trimmed.startsWith('```')) {
      flushParagraph();
      if (inCodeBlock) {
        blocks.push({
          type: 'codeBlock',
          code: codeBlockBuffer.join(NEWLINE),
        });
        codeBlockBuffer = [];
        inCodeBlock = false;
      } else {
        inCodeBlock = true;
      }
      continue;
    }

    if (inCodeBlock) {
      codeBlockBuffer.push(rawLine);
      continue;
    }

    if (!trimmed) {
      flushParagraph();
      continue;
    }

    // Horizontal rule: ---, ***, ___
    if (/^([-*_])\s*\1\s*\1[\s-*_]*$/.test(trimmed)) {
      flushParagraph();
      blocks.push({ type: 'hr' });
      continue;
    }

    // Heading: # to ######
    const headingMatch = trimmed.match(/^(#{1,6})\s+(.+)$/);
    if (headingMatch) {
      flushParagraph();
      const rawLevel = headingMatch[1].length;
      const level = (Math.min(4, Math.max(1, rawLevel)) as 1 | 2 | 3 | 4);
      const cleanHeading = headingMatch[2].replace(/\s+#+\s*$/, '').trim();
      blocks.push({
        type: 'heading',
        level,
        text: cleanHeading,
      });
      continue;
    }

    // Blockquote: > text
    const blockquoteMatch = trimmed.match(/^>\s?(.*)$/);
    if (blockquoteMatch) {
      flushParagraph();
      blocks.push({
        type: 'blockquote',
        text: blockquoteMatch[1],
      });
      continue;
    }

    // Unordered list item: -, *, + or •
    const unorderedMatch = rawLine.match(/^(\s*)([-*+•])\s+(.+)$/);
    if (unorderedMatch) {
      flushParagraph();
      const leadingSpaces = unorderedMatch[1].split(TAB_CHAR).join('  ').length;
      const indent = Math.min(3, Math.floor(leadingSpaces / 2));
      blocks.push({
        type: 'unorderedListItem',
        indent,
        text: unorderedMatch[3].trim(),
      });
      continue;
    }

    // Ordered list item: 1. or 1)
    const orderedMatch = rawLine.match(/^(\s*)(\d+[.)])\s+(.+)$/);
    if (orderedMatch) {
      flushParagraph();
      const leadingSpaces = orderedMatch[1].split(TAB_CHAR).join('  ').length;
      const indent = Math.min(3, Math.floor(leadingSpaces / 2));
      blocks.push({
        type: 'orderedListItem',
        indent,
        marker: orderedMatch[2],
        text: orderedMatch[3].trim(),
      });
      continue;
    }

    paragraphBuffer.push(trimmed);
  }

  if (inCodeBlock && codeBlockBuffer.length > 0) {
    blocks.push({
      type: 'codeBlock',
      code: codeBlockBuffer.join(NEWLINE),
    });
  }

  flushParagraph();
  return blocks;
}

function renderInlineSegments(
  text: string,
  baseTextStyle: TextStyle,
  isCompact: boolean,
  selectable: boolean
) {
  const segments = parseInlineMarkdown(text);

  return (
    <Text style={baseTextStyle} selectable={selectable}>
      {segments.map((segment, index) => {
        switch (segment.type) {
          case 'bold':
            return (
              <Text key={index} style={styles.boldText}>
                {segment.text}
              </Text>
            );
          case 'italic':
            return (
              <Text key={index} style={styles.italicText}>
                {segment.text}
              </Text>
            );
          case 'boldItalic':
            return (
              <Text key={index} style={styles.boldItalicText}>
                {segment.text}
              </Text>
            );
          case 'code':
            return (
              <Text
                key={index}
                style={[
                  styles.inlineCodeText,
                  isCompact ? styles.inlineCodeTextCompact : null,
                ]}
              >
                {segment.text}
              </Text>
            );
          case 'text':
          default:
            return segment.text;
        }
      })}
    </Text>
  );
}

/**
 * Renders structured Markdown content (headings, bold/italic, bullet/numbered lists,
 * blockquotes, code blocks, and dividers) using native React Native Text and View primitives.
 */
export function MarkdownText({
  content,
  variant = 'default',
  selectable = true,
}: MarkdownTextProps) {
  const isCompact = variant === 'compact';
  const blocks = parseMarkdownBlocks(content);
  const bodyStyle = isCompact ? styles.bodyTextCompact : styles.bodyText;

  return (
    <View
      style={[
        styles.container,
        isCompact ? styles.containerCompact : null,
      ]}
    >
      {blocks.map((block, index) => {
        switch (block.type) {
          case 'heading': {
            const headingStyle =
              block.level === 1
                ? isCompact
                  ? styles.h1Compact
                  : styles.h1
                : block.level === 2
                  ? isCompact
                    ? styles.h2Compact
                    : styles.h2
                  : block.level === 3
                    ? isCompact
                      ? styles.h3Compact
                      : styles.h3
                    : isCompact
                      ? styles.h4Compact
                      : styles.h4;

            return (
              <View
                key={index}
                style={[
                  styles.headingWrapper,
                  block.level <= 2 && !isCompact
                    ? styles.headingWithDivider
                    : null,
                ]}
              >
                {renderInlineSegments(
                  block.text,
                  headingStyle,
                  isCompact,
                  selectable
                )}
              </View>
            );
          }

          case 'unorderedListItem':
            return (
              <View
                key={index}
                style={[
                  styles.listItemRow,
                  { paddingLeft: block.indent * 14 },
                ]}
              >
                <Text
                  style={[
                    styles.listBullet,
                    isCompact ? styles.listBulletCompact : null,
                  ]}
                >
                  •
                </Text>
                <View style={styles.listItemContent}>
                  {renderInlineSegments(
                    block.text,
                    bodyStyle,
                    isCompact,
                    selectable
                  )}
                </View>
              </View>
            );

          case 'orderedListItem':
            return (
              <View
                key={index}
                style={[
                  styles.listItemRow,
                  { paddingLeft: block.indent * 14 },
                ]}
              >
                <Text
                  style={[
                    styles.orderedListMarker,
                    isCompact ? styles.orderedListMarkerCompact : null,
                  ]}
                >
                  {block.marker}
                </Text>
                <View style={styles.listItemContent}>
                  {renderInlineSegments(
                    block.text,
                    bodyStyle,
                    isCompact,
                    selectable
                  )}
                </View>
              </View>
            );

          case 'blockquote':
            return (
              <View key={index} style={styles.blockquoteContainer}>
                {renderInlineSegments(
                  block.text,
                  isCompact
                    ? styles.blockquoteTextCompact
                    : styles.blockquoteText,
                  isCompact,
                  selectable
                )}
              </View>
            );

          case 'codeBlock':
            return (
              <View key={index} style={styles.codeBlockContainer}>
                <Text
                  style={[
                    styles.codeBlockText,
                    isCompact ? styles.codeBlockTextCompact : null,
                  ]}
                  selectable={selectable}
                >
                  {block.code}
                </Text>
              </View>
            );

          case 'hr':
            return <View key={index} style={styles.horizontalRule} />;

          case 'paragraph':
          default:
            return (
              <View key={index} style={styles.paragraphContainer}>
                {renderInlineSegments(
                  block.text,
                  bodyStyle,
                  isCompact,
                  selectable
                )}
              </View>
            );
        }
      })}
    </View>
  );
}

const MONOSPACE_FONT = Platform.select({
  ios: 'Menlo',
  android: 'monospace',
  default: 'monospace',
});

const styles = StyleSheet.create({
  container: {
    gap: 10,
  },
  containerCompact: {
    gap: 6,
  },
  paragraphContainer: {
    width: '100%',
  },
  headingWrapper: {
    marginTop: 4,
  },
  headingWithDivider: {
    borderBottomWidth: 1,
    borderBottomColor: '#334155',
    paddingBottom: 6,
  },
  h1: {
    color: '#F8FAFC',
    fontSize: 20,
    lineHeight: 27,
    fontWeight: '800',
  },
  h1Compact: {
    color: '#F8FAFC',
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '800',
  },
  h2: {
    color: '#38BDF8',
    fontSize: 17,
    lineHeight: 24,
    fontWeight: '700',
  },
  h2Compact: {
    color: '#38BDF8',
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '700',
  },
  h3: {
    color: '#4ADE80',
    fontSize: 15,
    lineHeight: 22,
    fontWeight: '700',
  },
  h3Compact: {
    color: '#4ADE80',
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '700',
  },
  h4: {
    color: '#E2E8F0',
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '700',
  },
  h4Compact: {
    color: '#E2E8F0',
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '700',
  },
  bodyText: {
    color: '#F8FAFC',
    fontSize: 15,
    lineHeight: 22,
  },
  bodyTextCompact: {
    color: '#F8FAFC',
    fontSize: 13,
    lineHeight: 19,
  },
  boldText: {
    fontWeight: '700',
    color: '#FFFFFF',
  },
  italicText: {
    fontStyle: 'italic',
    color: '#E2E8F0',
  },
  boldItalicText: {
    fontWeight: '700',
    fontStyle: 'italic',
    color: '#FFFFFF',
  },
  inlineCodeText: {
    fontFamily: MONOSPACE_FONT,
    backgroundColor: '#0F172A',
    color: '#38BDF8',
    fontSize: 13,
  },
  inlineCodeTextCompact: {
    fontSize: 12,
  },
  listItemRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  listBullet: {
    color: '#38BDF8',
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '800',
    width: 14,
    textAlign: 'center',
  },
  listBulletCompact: {
    fontSize: 14,
    lineHeight: 19,
    width: 12,
  },
  orderedListMarker: {
    color: '#38BDF8',
    fontSize: 14,
    lineHeight: 22,
    fontWeight: '700',
    minWidth: 22,
  },
  orderedListMarkerCompact: {
    fontSize: 12,
    lineHeight: 19,
    minWidth: 18,
  },
  listItemContent: {
    flex: 1,
  },
  blockquoteContainer: {
    borderLeftWidth: 3,
    borderLeftColor: '#38BDF8',
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 6,
  },
  blockquoteText: {
    color: '#CBD5E1',
    fontSize: 14,
    lineHeight: 21,
    fontStyle: 'italic',
  },
  blockquoteTextCompact: {
    color: '#CBD5E1',
    fontSize: 12,
    lineHeight: 18,
    fontStyle: 'italic',
  },
  codeBlockContainer: {
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 10,
    padding: 12,
  },
  codeBlockText: {
    fontFamily: MONOSPACE_FONT,
    color: '#E2E8F0',
    fontSize: 13,
    lineHeight: 19,
  },
  codeBlockTextCompact: {
    fontSize: 12,
    lineHeight: 17,
  },
  horizontalRule: {
    height: 1,
    backgroundColor: '#334155',
    marginVertical: 4,
  },
});
