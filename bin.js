const { arch, type } = require("os");
const { join } = require("path");
const {
  existsSync,
  mkdirSync,
  mkdtempSync,
  renameSync,
  rmSync,
  lstatSync,
} = require("fs");
const { spawnSync } = require("child_process");
const axios = require("axios");
const tar = require("tar");
const version = require(join(__dirname, "package.json")).version.split("-")[0];

const osType = type();
const osArch = arch();

const goos = {
  Windows_NT: "windows",
  Linux: "linux",
  Darwin: "darwin",
}[osType];

const goarch = {
  arm64: "arm64",
  x64: "amd64",
}[osArch];

if (goos === undefined || goarch === undefined) {
  throw new Error(`Unsupported OS: ${osType} ${osArch}`);
}

/*! Copyright (c) 2019 Avery Harnish - MIT License */
class Binary {
  constructor(name, url, installDirectory) {
    this.url = url;
    this.name = name;
    this.installDirectory = installDirectory;

    this.binaryName = goos === "windows" ? `${name}.exe` : name;
    this.binaryPath = join(installDirectory, this.binaryName);
  }

  async install(fetchOptions, suppressLogs = false) {
    if (existsSync(this.binaryPath)) {
      if (!suppressLogs) {
        console.info(
          `${this.name} is already installed, skipping installation.`,
        );
      }
      return;
    }

    mkdirSync(this.installDirectory, { recursive: true });

    if (!suppressLogs) {
      console.info(`Downloading release from ${this.url}`);
    }

    // A partial download must never look like an installed binary.
    const temp = mkdtempSync(join(this.installDirectory, ".install-"));
    try {
      const { data } = await axios({
        ...fetchOptions,
        url: this.url,
        responseType: "stream",
      });
      await tar.extract({ input: data, strip: 1, cwd: temp, strict: true });
      const extracted = join(temp, this.binaryName);
      if (!lstatSync(extracted, { throwIfNoEntry: false })?.isFile()) {
        throw new Error(`Missing ${this.binaryName} in release archive`);
      }
      renameSync(extracted, this.binaryPath);
    } catch (error) {
      throw new Error(`Error fetching release: ${error.message}`, {
        cause: error,
      });
    } finally {
      rmSync(temp, { recursive: true, force: true });
    }

    if (!suppressLogs) {
      console.info(`${this.name} has been installed!`);
    }
  }

  run(fetchOptions) {
    this.install(fetchOptions, true)
      .then(() => {
        const [, , ...args] = process.argv;

        const options = { cwd: process.cwd(), stdio: "inherit" };

        const result = spawnSync(this.binaryPath, args, options);

        if (result.error) {
          throw result.error;
        }

        process.exit(result.status ?? 1);
      })
      .catch((e) => {
        console.error(e.message);
        process.exit(1);
      });
  }
}

const binary = new Binary(
  "xmit",
  `https://github.com/xmit-dev/xmit/releases/download/v${version}/xmit_${version}_${goos}_${goarch}.tgz`,
  join(__dirname, `${goos}-${goarch}`),
);

module.exports = binary;
