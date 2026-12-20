/**
 * Preprocessor for IBM i COBOL.
 *
 * Responsibilities:
 *  1. Extract PROCESS statement options.
 *  2. Stub COPY / /COPY / /INCLUDE directives (record them; full expansion
 *     requires a live IBM i connection and is deferred to a future phase).
 *  3. Remove sequence number and comment tokens so the parser sees clean input.
 *  4. Flatten continuation lines (future work marker).
 */

import {
  Token,
  TokenType,
  SourceFormat,
} from './types.js';

// ---------------------------------------------------------------------------
// CopyDirective – recorded but not expanded in phase 1
// ---------------------------------------------------------------------------

export interface CopyDirective {
  /** Raw value of the COPY token. */
  raw: string;
  /** Member name parsed from the directive, if determinable. */
  memberName?: string;
  /** Library/schema qualifier, if present. */
  library?: string;
  range: { line: number; column: number };
}

// ---------------------------------------------------------------------------
// PreprocessorResult
// ---------------------------------------------------------------------------

export interface PreprocessorResult {
  /** Filtered token stream: sequence numbers and comments removed. */
  tokens: Token[];
  processOptions: string[];
  copyDirectives: CopyDirective[];
  sourceFormat: SourceFormat;
}

// ---------------------------------------------------------------------------
// parseCopyDirective – best-effort member/library extraction
// ---------------------------------------------------------------------------

function parseCopyDirective(raw: string): { memberName?: string; library?: string } {
  // Forms:
  //   COPY MEMBERNAME
  //   COPY MEMBERNAME OF LIBRARY
  //   COPY MEMBERNAME IN LIBRARY
  //   /COPY LIBRARY/MEMBERNAME
  //   /COPY MEMBERNAME
  //   /INCLUDE MEMBERNAME
  const slashCopyMatch = raw.match(/^\/(?:COPY|INCLUDE)\s+(?:(\w+)\/)?(\w+)/i);
  if (slashCopyMatch) {
    return { library: slashCopyMatch[1], memberName: slashCopyMatch[2] };
  }
  const copyMatch = raw.match(/^COPY\s+(\S+?)(?:\s+(?:OF|IN)\s+(\S+))?[\s.]*$/i);
  if (copyMatch) {
    return { memberName: copyMatch[1], library: copyMatch[2] };
  }
  return {};
}

// ---------------------------------------------------------------------------
// preprocess
// ---------------------------------------------------------------------------

/**
 * Filter and analyze a token stream produced by the lexer.
 */
export function preprocess(
  tokens: Token[],
  processOptions: string[],
  sourceFormat: SourceFormat,
): PreprocessorResult {
  const filtered: Token[] = [];
  const copyDirectives: CopyDirective[] = [];

  for (const token of tokens) {
    switch (token.type) {
      case TokenType.SequenceNumber:
      case TokenType.Comment:
        // Drop — not needed by the parser
        break;

      case TokenType.ProcessStatement:
        // Already extracted by the lexer; just drop the token itself
        break;

      case TokenType.FreeFormatToggle:
        // Drop — format tracking is handled by lexer, not needed downstream
        break;

      case TokenType.CopyStatement: {
        const { memberName, library } = parseCopyDirective(token.value);
        copyDirectives.push({
          raw: token.value,
          memberName,
          library,
          range: { line: token.range.start.line, column: token.range.start.column },
        });
        // Keep the token so the parser can see COPY boundaries
        filtered.push(token);
        break;
      }

      default:
        filtered.push(token);
        break;
    }
  }

  return {
    tokens: filtered,
    processOptions,
    copyDirectives,
    sourceFormat,
  };
}
