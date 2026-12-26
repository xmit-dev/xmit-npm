const assert = require("node:assert/strict");
const { mkdtempSync, readdirSync, readFileSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const { Readable } = require("node:stream");
const { test } = require("node:test");
const tar = require("tar");
const { constructor: Binary } = require("./bin.js");

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), "xmit-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return new Binary("xmit", "https://example.com/release.tgz", dir);
}

function release(filename) {
  return {
    adapter: async () => ({
      data: Readable.fromWeb(
        tar.create({ gzip: true }, [
          new tar.WriteEntry(
            { path: `release/${filename}`, mode: 0o755 },
            "xmit",
          ),
        ]),
      ),
    }),
  };
}

test("installs a streamed .tgz and reuses the extracted executable", async (t) => {
  const binary = fixture(t);
  await binary.install(release(binary.binaryName), true);
  assert.equal(readFileSync(binary.binaryPath, "utf8"), "xmit");
  await binary.install(
    { adapter: () => assert.fail("unexpected download") },
    true,
  );
});

test("rejects archives without the executable and allows a retry", async (t) => {
  const binary = fixture(t);
  await assert.rejects(
    binary.install(release("README.md"), true),
    /Missing xmit/,
  );
  assert.deepEqual(readdirSync(binary.installDirectory), []);
  await binary.install(release(binary.binaryName), true);
  assert.equal(readFileSync(binary.binaryPath, "utf8"), "xmit");
});
