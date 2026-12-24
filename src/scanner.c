// Line-break rules of the Aiken lexer: a `(` that starts a line never calls
// what precedes it, and a `-` that starts a line negates instead of
// subtracting. Both markers are empty tokens that say the next character may
// continue the expression before it.

#include "tree_sitter/parser.h"

#include <wctype.h>

enum TokenType {
  CALL_MARKER,
  MINUS_MARKER,
  ERROR_SENTINEL,
};

void *tree_sitter_aiken_external_scanner_create(void) { return NULL; }

void tree_sitter_aiken_external_scanner_destroy(void *payload) { (void)payload; }

unsigned tree_sitter_aiken_external_scanner_serialize(void *payload, char *buffer) {
  (void)payload;
  (void)buffer;
  return 0;
}

void tree_sitter_aiken_external_scanner_deserialize(void *payload, const char *buffer, unsigned length) {
  (void)payload;
  (void)buffer;
  (void)length;
}

bool tree_sitter_aiken_external_scanner_scan(void *payload, TSLexer *lexer, const bool *valid_symbols) {
  (void)payload;
  if (valid_symbols[ERROR_SENTINEL]) {
    return false;
  }

  while (iswspace(lexer->lookahead)) {
    if (lexer->lookahead == '\n') {
      return false;
    }
    lexer->advance(lexer, true);
  }
  lexer->mark_end(lexer);

  if (valid_symbols[CALL_MARKER] && lexer->lookahead == '(') {
    lexer->result_symbol = CALL_MARKER;
    return true;
  }

  if (valid_symbols[MINUS_MARKER] && lexer->lookahead == '-') {
    lexer->advance(lexer, false);
    lexer->result_symbol = MINUS_MARKER;
    // `->` is the arrow of a clause.
    return lexer->lookahead != '>';
  }

  return false;
}
