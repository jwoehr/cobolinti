/**
 * IBM i COBOL parser entry point.
 *
 * The implementation lives in ./parser/. This module keeps the public import
 * path stable for the linter and the tests.
 */

export { Parser, parse } from './parser/index.js';
