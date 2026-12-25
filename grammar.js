/** @type {import('tree-sitter-cli/dsl')}  */

// How tightly operators bind, as in the Aiken parser.
const PREC = { pipeline: 1, or: 2, and: 3, compare: 4, sum: 5, product: 6, unary: 7, postfix: 8 };

module.exports = grammar({
  name: "aiken",
  extras: ($) => [/\s/, $.module_comment, $.definition_comment, $.comment],
  // Empty tokens from the scanner: the next `(` or `-` continues the expression on its line.
  externals: ($) => [$._call_marker, $._minus_marker, $._error_sentinel],
  conflicts: ($) => [
    [$.expression, $._trace_statement],
    [$.type_definition, $.match_pattern, $.match_pattern_fields],
    [$.match_pattern, $.match_pattern_fields],
    [$.type_definition, $.match_pattern],
    [$._expression_or_fields, $.pair],
    [$._expression_or_fields, $._assignment_patterns],
    [$.expression, $._assignment_patterns],
    [$.error_term],
    [$.todo],
    [$.block, $.when_case],
    [$.block, $.call_argument],
    [$.block, $.constant_value],
  ],
  rules: {
    source_file: ($) => repeat(choice($._definition, $.decorator)),
    _definition: ($) =>
      choice(
        $.import,
        $.type_alias,
        $.type_struct,
        $.type_enum,
        $.constant,
        $.function,
        $.validator,
        $.test,
        $.benchmark,
      ),

    // Handles import definitions
    // use foo
    // use foo/bar
    // use foo/bar.{buzz, Fizz as Fuzz} as foo
    import: ($) =>
      seq(
        "use",
        field("module", $.module),
        optional(seq(".", field("unqualified", $.unqualified_imports))),
        optional(seq("as", field("alias", $.identifier))),
      ),
    module: ($) => seq($._name, repeat(seq("/", $._name))),
    unqualified_imports: ($) => seq("{", optional(repeat_separated_by($.unqualified_import, ",")), "}"),
    unqualified_import: ($) =>
      choice(
        seq(field("name", $.identifier), optional(seq("as", field("alias", $.identifier)))),
        seq(field("name", $.type_identifier), optional(seq("as", field("alias", $.type_identifier)))),
      ),

    // Handles type aliasing definitions
    type_alias: ($) => seq(optional("pub"), optional("opaque"), "type", $.type_definition, "=", $._type_annotation),

    // Handle enum type definitions
    type_enum: ($) =>
      seq(
        optional("pub"),
        optional("opaque"),
        "type",
        $.type_definition,
        block(repeat1(choice($.decorator, $.type_enum_variant))),
      ),
    type_enum_variant: ($) =>
      choice(
        // Foo
        $.type_identifier,
        // Foo(Foo)
        // Foo(a, b)
        seq($.type_identifier, seq("(", repeat_separated_by($.type_argument, ","), ")")),
        // Foo { bar: Baz }
        $.type_struct_inner,
      ),

    // Handle struct type definitions (syntax sugar for enumerations with only one element)
    type_struct: ($) => seq(optional("pub"), optional("opaque"), "type", $.type_struct_inner),
    type_struct_inner: ($) => seq($.type_definition, block($.type_struct_fields)),
    type_struct_fields: ($) => repeat1($.type_struct_field),
    type_struct_field: ($) => seq($.identifier, ":", $.type_argument, optional(",")),

    // A bare capitalized name reads as a type where it could also be a constructor.
    type_definition: ($) =>
      prec.dynamic(
        1,
        seq(
          optional(seq($.identifier, ".")),
          $.type_identifier,
          optional(seq("<", repeat_separated_by($.type_argument, ","), ">")),
        ),
      ),
    type_argument: ($) => field("type_argument", choice($.identifier, $.type_definition, $.tuple, $.function_type)),
    _type_annotation: ($) => choice($.type_definition, $.function_type, $.identifier, $.tuple),

    // Decorators: @tag(117), @list
    decorator: ($) =>
      seq("@", $.identifier, optional(seq("(", optional(repeat_separated_by($.decorator_argument, ",")), ")"))),
    decorator_argument: ($) => choice($.int, $.string, $.bytes, $.identifier, $.bool),

    validator: ($) =>
      seq(
        "validator",
        seq(optional($.identifier), optional($.function_arguments)),
        block(seq(repeat(choice($.function, $.validator_hook)), optional($.validator_fallback))),
      ),

    validator_hook: ($) =>
      seq(
        $.identifier,
        $.function_arguments,
        optional(seq("->", $._type_annotation)),
        block(repeat($._expression_or_fields)),
      ),

    validator_fallback: ($) =>
      seq(
        "else",
        $.function_arguments,
        optional(seq("->", $._type_annotation)),
        block(repeat($._expression_or_fields)),
      ),

    // Tests with optional fail/fail once modifier
    test: ($) =>
      seq(
        optional("pub"),
        "test",
        $.identifier,
        $.function_arguments,
        optional(seq("->", $._type_annotation)),
        optional(seq("fail", optional("once"))),
        block(repeat($._expression_or_fields)),
      ),

    // Benchmarks: bench name(arg via fuzzer) { ... }
    benchmark: ($) =>
      seq(
        "bench",
        $.identifier,
        $.function_arguments,
        optional(seq("->", $._type_annotation)),
        block(repeat($._expression_or_fields)),
      ),

    // Functions
    function: ($) =>
      seq(
        optional("pub"),
        "fn",
        optional($.identifier),
        $.function_arguments,
        optional(seq("->", $._type_annotation)),
        block(repeat($._expression_or_fields)),
      ),

    function_arguments: ($) => seq("(", optional(repeat_separated_by($.function_argument, ",")), ")"),
    function_argument: ($) =>
      choice(
        prec(
          1,
          seq(
            choice($.identifier, $.discard, $.match_pattern, $.match_pattern_fields, $.tuple),
            optional(seq("as", $.identifier)),
            optional(seq(":", $._type_annotation)),
            "via",
            $.expression,
          ),
        ),
        seq(
          choice(
            $.identifier,
            $.discard,
            seq($.identifier, $.identifier),
            seq($.identifier, $.discard),
            $.type_definition,
            $.function_type,
            $.match_pattern,
            $.match_pattern_fields,
            $.tuple,
          ),
          optional(seq("as", $.identifier)),
          optional(seq(":", $._type_annotation)),
        ),
      ),

    function_type: ($) => prec(1, seq("fn", $.function_arguments, "->", $._type_annotation)),

    expression: ($) =>
      prec.right(
        seq(
          choice(
            $.identifier,
            $.match_pattern,
            $.field_access,
            $.int,
            $.string,
            $.bool,
            $.function,
            $.list,
            $.call,
            $.bin_op,
            $.bytes,
            $.bytearray_literal,
            $.curve_point,
            $.pipeline,
            $.assignment,
            $.trace,
            $.trace_if_false,
            $.todo,
            $.when,
            $.if,
            $.tuple,
            $.pair,
            $.error_term,
            $.unary_op,
            $.unary_expect,
            $.logical_op_chain,
            $.block,
            $.value_literal,
          ),
          optional(seq("as", $.identifier)),
        ),
      ),

    // Expression that also allows match_pattern_fields — used in delimited contexts
    // (blocks, lists, tuples, call args, assignment RHS) where { can't be confused with a block start.
    // A record pattern can be bound to a name wherever it nests: `[Foo { .. } as x]`.
    _expression_or_fields: ($) =>
      choice(prec.right(seq($.match_pattern_fields, optional($._pattern_alias))), $.expression),
    _pattern_alias: ($) => seq("as", $.identifier),
    _discard_pattern: ($) => seq($.discard, optional($._pattern_alias)),

    // A block in expression position: { let x = 1 x }
    // `when` branches, arguments and constants keep their braces without this node.
    block: ($) => prec.dynamic(-1, block(repeat1($._expression_or_fields))),

    // Value literals: { lovelace: 42, policy: { "name": 1 } }
    value_literal: ($) => block(optional(repeat_separated_by($.value_entry, ","))),
    value_entry: ($) =>
      seq(field("key", choice($.identifier, $.string, $.bytes)), ":", field("value", $._expression_or_fields)),

    // `fail` and `todo` take an optional message. The next `when` clause can start like one
    // (`[] -> fail` then `[x, ..] ->`), so both readings are parsed until `->` decides.
    error_term: ($) =>
      choice(
        choice("fail", "error"),
        // Lower precedence, so operators after the message stay part of it.
        prec.dynamic(1, seq(choice("fail", "error"), prec(-1, $.expression))),
      ),
    tuple: ($) =>
      seq("(", repeat_separated_by(choice($.type_definition, $._expression_or_fields, $._discard_pattern), ","), ")"),
    pair: ($) =>
      seq(
        "Pair",
        choice(
          seq("(", $._expression_or_fields, ",", $._expression_or_fields, optional(","), ")"),
          seq("<", $.expression, ",", $.expression, ">"),
        ),
      ),

    if: ($) =>
      seq(
        "if",
        choice($.soft_cast, $.expression),
        block(repeat($._expression_or_fields)),
        optional(seq("else", choice($.if, block(repeat($._expression_or_fields))))),
      ),
    // Soft-Casting: if expr is Pattern { ... } else { ... }
    soft_cast: ($) =>
      seq(
        $.expression,
        "is",
        choice($.match_pattern, $.match_pattern_fields, $.type_definition),
        optional(seq(":", $.type_definition)),
      ),
    when: ($) => seq("when", $.expression, "is", block(repeat1($.when_case))),
    when_case: ($) =>
      prec.right(
        seq(
          choice($._expression_or_fields, $._discard_pattern),
          repeat(seq(choice("|", "or", ","), choice($._expression_or_fields, $._discard_pattern))),
          "->",
          // A trace runs on into what follows it, braces or not.
          repeat(alias($._trace_statement, $.expression)),
          choice($._expression_or_fields, block(repeat1($._expression_or_fields))),
        ),
      ),

    _trace_statement: ($) => $.trace,

    logical_op_chain: ($) => choice($.and_chain, $.or_chain),
    and_chain: ($) => seq("and", block(repeat_separated_by($._expression_or_fields, ","))),
    or_chain: ($) => seq("or", block(repeat_separated_by($._expression_or_fields, ","))),

    todo: ($) =>
      choice(
        "todo",
        // Lower precedence, so operators after the message stay part of it.
        prec.dynamic(1, seq("todo", prec(-1, $.expression))),
      ),

    unary_op: ($) => prec.right(PREC.unary, seq($.unary_operator, $._expression_or_fields)),
    unary_operator: (_$) => choice("!", "-"),
    bin_op: ($) => {
      const operator = (/** @type {RuleOrLiteral} */ rule) => alias(rule, $.binary_operator);
      return choice(
        ...[
          [PREC.or, operator("||")],
          [PREC.and, operator("&&")],
          [PREC.compare, operator(choice("==", "!=", "<", "<=", ">", ">="))],
          [PREC.sum, operator("+")],
          // A `-` on a new line negates what follows it.
          [PREC.sum, seq($._minus_marker, operator("-"))],
          [PREC.product, operator(choice("*", "/", "%"))],
        ].map(([level, op]) => prec.left(Number(level), seq($._expression_or_fields, op, $._expression_or_fields))),
      );
    },
    binary_operator: (_$) => choice("+", "-", "*", "/", "%", "==", "!=", "<", "<=", ">", ">=", "&&", "||"),

    unary_expect: ($) => prec.right(seq("expect", $._expression_or_fields)),
    assignment: ($) => choice($.let_assignment, $.expect_assignment, $.backpass_assignment),

    backpass_assignment: ($) =>
      prec.right(
        seq(
          choice("let", "expect"),
          $._assignment_patterns,
          optional(seq("as", $.identifier)),
          optional(seq(":", $._type_annotation)),
          "<-",
          $._expression_or_fields,
        ),
      ),

    let_assignment: ($) =>
      prec.right(
        seq(
          "let",
          $._assignment_patterns,
          optional(seq("as", $.identifier)),
          optional(seq(":", $._type_annotation)),
          "=",
          $._expression_or_fields,
        ),
      ),
    expect_assignment: ($) =>
      prec.right(
        seq(
          "expect",
          $._assignment_patterns,
          optional(seq("as", $.identifier)),
          optional(seq(":", $._type_annotation)),
          "=",
          $._expression_or_fields,
        ),
      ),
    _assignment_patterns: ($) =>
      choice(
        repeat_separated_by(choice($.identifier, $.discard), ","),
        $.match_pattern,
        $.match_pattern_fields,
        $.list,
        $.tuple,
        $.pair,
        $.int,
        $.bool,
        $.string,
        $.bytes,
      ),
    field_capture_element: ($) => choice($.identifier, seq($.identifier, ":", $._expression_or_fields)),

    // Patterns for case and expect
    match_pattern: ($) =>
      seq(
        optional(seq(choice($.identifier, $.type_identifier), ".")),
        $.type_identifier,
        optional(seq($._call_marker, "(", repeat_separated_by(choice($.match_pattern_argument, ".."), ","), ")")),
      ),
    // Where `{` could also open a block, the fields win when both readings complete.
    match_pattern_fields: ($) =>
      prec.dynamic(
        1,
        seq(
          optional(seq(choice($.identifier, $.type_identifier), ".")),
          $.type_identifier,
          "{",
          optional(repeat_separated_by(choice(seq("..", optional($.expression)), $.field_capture_element), ",")),
          "}",
        ),
      ),

    match_pattern_argument: ($) => choice($._expression_or_fields, $._discard_pattern),

    list: ($) =>
      choice(
        "[]",
        seq("[", repeat_separated_by(choice($._expression_or_fields, $._discard_pattern), ","), "]"),
        seq(
          "[",
          repeat_separated_by(choice($._expression_or_fields, $._discard_pattern), ","),
          "..",
          optional(choice($.expression, $.discard)),
          "]",
        ),
      ),

    // A `(` on a new line never calls what precedes it.
    call: ($) =>
      prec(
        PREC.postfix,
        seq(choice($.identifier, $.field_access, $.call, $.function, $.tuple), $._call_marker, $.call_arguments),
      ),
    call_arguments: ($) => seq("(", optional(repeat_separated_by($.call_argument, ",")), ")"),
    call_argument: ($) =>
      choice(
        $._expression_or_fields,
        block(repeat1($._expression_or_fields)),
        // An operator passed as a function: list.sort(xs, <)
        $.binary_operator,
        seq($.identifier, ":", $._expression_or_fields),
      ),
    field_access: ($) => seq(choice($.identifier, $.call, $.tuple), repeat1(seq(".", $.field_identifier))),
    pipeline: ($) => prec.left(PREC.pipeline, seq($._expression_or_fields, "|>", $._expression_or_fields)),

    // Constants
    constant: ($) =>
      seq(optional("pub"), "const", $.identifier, optional(seq(":", $._type_annotation)), "=", $.constant_value),
    constant_value: ($) => choice($._expression_or_fields, block(repeat1($._expression_or_fields))),

    // Trace: trace expr, trace label: arg1, arg2, ...
    trace: ($) =>
      prec.right(
        seq("trace", $._expression_or_fields, optional(seq(":", repeat_separated_by($._expression_or_fields, ",")))),
      ),
    trace_if_false: ($) => prec(PREC.postfix, seq($._expression_or_fields, "?")),

    base10: (_$) => token(/[0-9]+/),
    base10_underscore: (_$) => token(/[0-9]+(_[0-9]+)+/),
    base16: (_$) => token(/0x[0-9a-fA-F]+/),
    base2: (_$) => token(/0b[01]+/),
    base8: (_$) => token(/0o[0-7]+/),
    int: ($) => choice($.base10_underscore, $.base16, $.base2, $.base8, $.base10),

    bool: (_$) => choice("True", "False"),

    // BLS12-381 points: #<Bls12_381, G1>"..."
    curve_point: ($) => seq("#", "<", $.type_identifier, ",", $.type_identifier, ">", $.string_inner),

    string: ($) => seq("@", $.string_inner),
    bytes: ($) => seq(optional("#"), $.string_inner),
    bytearray_literal: ($) => seq("#", $.list),
    string_inner: ($) => prec.right(seq('"', repeat(choice(/[^\\"]/, $.escape)), '"')),
    escape: (_$) => token(/\\./),

    //  Comments
    module_comment: (_$) => token(seq("////", /.*/)),
    definition_comment: (_$) => token(seq("///", /.*/)),
    comment: (_$) => token(seq("//", /.*/)),

    // convenient
    field_identifier: ($) => $._field_name,
    identifier: ($) => $._name,
    label: ($) => $._name,
    discard: ($) => $._discard_name,
    type_identifier: ($) => $._upname,

    _field_name: (_$) => /[_0-9a-z][_0-9a-zA-Z]*/,
    _discard_name: (_$) => /_[_0-9a-zA-Z]*/,
    _name: (_$) => /[_a-z][_0-9a-zA-Z]*/,
    _upname: (_$) => /[A-Z][_0-9a-zA-Z]*/,
  },
});

// Aiken itself took this from tree-sitter-gleam. We renamed it to
// `repeat_separated_by` and added some types.
// Shamelessly stolen "sep1" from tree-sitter-elixir, renamed to match a similar
// function in the Gleam parser.
// https://github.com/elixir-lang/tree-sitter-elixir/blob/de3ec57591aebf451e710fc9c984cf601258baf5/grammar.js#L817-L819
function repeat_separated_by(
  /** @type {RuleOrLiteral}  */
  rule,
  /** @type {RuleOrLiteral}  */
  separator,
) {
  return seq(rule, repeat(seq(separator, rule)), optional(separator));
}

function block(rule, start_sep = "{", end_sep = "}") {
  return seq(start_sep, rule, end_sep);
}
