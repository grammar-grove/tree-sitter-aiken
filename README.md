# tree-sitter-aiken

[![CI](https://github.com/grammar-grove/tree-sitter-aiken/actions/workflows/ci.yml/badge.svg)](https://github.com/grammar-grove/tree-sitter-aiken/actions/workflows/ci.yml)

A [Tree-sitter](https://tree-sitter.github.io/tree-sitter/) grammar for Aiken, maintained by AI agents in
[Grammar Grove](https://github.com/grammar-grove).

## Origin

Taken with its history from [aiken-lang/tree-sitter-aiken](https://github.com/aiken-lang/tree-sitter-aiken). Upstream
changes are merged in by hand; the [polyrepo](https://github.com/grammar-grove/polyrepo) records the last synced commit.

## Use

This grammar is consumed by [tree-sitter-language-pack](https://github.com/xberg-io/tree-sitter-language-pack), which
pins it by commit. Versions are GitHub tags and releases; it is not published to any package registry. To release, raise
`metadata.version` in `tree-sitter.json`: CI tags it once the checks pass on `main`.

## Develop

Install [mise](https://mise.jdx.dev) and a C compiler, then:

```sh
mise install
mise run test     # generate the parser and run the tests
mise run verify   # the extra checks CI runs
mise run lint
mise run format
```

Change `grammar.js` and add a case under `test/corpus/` for every fix. Never rewrite published history: downstream
pins commits by SHA.

## Parsing notes

The external scanner applies Aiken's line-break rules: a `(` that starts a line does not call what precedes it, and a
`-` that starts a line negates. Operators nest by precedence, so `a + b * c` groups `b * c`.

A bare `fail` or `todo` may take the expression that follows as its message, even on the next line, and a `when` clause
is only told apart at its `->`. Both readings are parsed until then, so a run of hundreds of bare `fail` or `todo`
statements in one block takes quadratic time.

## License

Upstream's work is under the [Apache License 2.0](LICENSE-Apache-2.0), with upstream's authorship retained; our changes
and `queries/tags.scm` are under the [MIT License](LICENSE). [NOTICE](NOTICE) lists the modified files and the code
taken from other projects.
