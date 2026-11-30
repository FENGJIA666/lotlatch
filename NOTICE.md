# Third-party notices

LotLatch distributes the original ethers 6.15.0 browser ES module as `public/ethers.min.js`. The upstream browser source map identifies four packages inside that bundle. License files accompany the browser assets so the notices travel with a standalone deployment.

| Browser component | Source and license |
| --- | --- |
| ethers 6.15.0 | [ethers.js](https://github.com/ethers-io/ethers.js) · [MIT, Richard Moore](public/ethers-LICENSE.md) |
| @adraffy/ens-normalize 1.10.1 | [ens-normalize.js](https://github.com/adraffy/ens-normalize.js) · [MIT, Andrew Raffensperger](public/licenses/ens-normalize.txt) |
| @noble/curves 1.2.0 | [noble-curves](https://github.com/paulmillr/noble-curves) · [MIT, Paul Miller](public/licenses/noble-curves.txt) |
| @noble/hashes 1.3.2 | [noble-hashes](https://github.com/paulmillr/noble-hashes) · [MIT, Paul Miller](public/licenses/noble-hashes.txt) |
| aes-js 4.0.0-beta.5 | [aes-js](https://github.com/ricmoo/aes-js) · [MIT, Richard Moore](public/licenses/aes-js.txt) |

The Node.js scripts also use ethers. Development installs two additional direct dependencies through npm.

| Development tool | Source and license |
| --- | --- |
| solc 0.8.30 | [solc-js wrapper, MIT](https://github.com/argotorg/solc-js/blob/v0.8.30/LICENSE) · [underlying Solidity compiler, GPLv3](https://github.com/argotorg/solidity/blob/v0.8.30/LICENSE.txt) |
| ganache 7.9.2 | [Ganache, MIT](https://github.com/trufflesuite/ganache) |

The [package manifest](package.json) and [lockfile](package-lock.json) identify the versions installed for local development. Installed npm packages carry their upstream notices.
