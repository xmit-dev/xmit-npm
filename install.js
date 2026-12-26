#!/usr/bin/env node
require("./bin.js")
  .install()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
