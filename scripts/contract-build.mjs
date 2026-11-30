import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import solc from 'solc';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function compilerInput(source) {
  return {
    language: 'Solidity',
    sources: { [source]: { content: fs.readFileSync(path.join(root, source), 'utf8') } },
    settings: {
      evmVersion: 'paris',
      optimizer: { enabled: true, runs: 200 },
      outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object', 'evm.deployedBytecode.object'] } }
    }
  };
}

export function compileContract(source, name) {
  const output = JSON.parse(solc.compile(JSON.stringify(compilerInput(source))));
  const errors = (output.errors || []).filter(message => message.severity === 'error');
  if (errors.length) throw new Error(errors.map(message => message.formattedMessage).join('\n'));
  const contract = output.contracts[source][name];
  return { abi: contract.abi, bytecode: '0x' + contract.evm.bytecode.object,
    deployedBytecode: '0x' + contract.evm.deployedBytecode.object };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const lot = compileContract('contracts/LotLatch.sol', 'LotLatch');
  const fixture = compileContract('test/TestUSD8.sol', 'TestUSD8');
  fs.mkdirSync(path.join(root, 'build'), { recursive: true });
  fs.mkdirSync(path.join(root, 'public'), { recursive: true });
  fs.writeFileSync(path.join(root, 'build/LotLatch.standard-input.json'),
    JSON.stringify(compilerInput('contracts/LotLatch.sol'), null, 2) + '\n');
  for (const [name, artifact] of [['LotLatch', lot], ['TestUSD8', fixture]]) {
    fs.writeFileSync(path.join(root, 'build', name + '.json'), JSON.stringify(artifact, null, 2) + '\n');
  }
  fs.writeFileSync(path.join(root, 'public/contract.js'),
    '// Generated from contracts/LotLatch.sol by npm run compile.\nexport const lotAbi = ' +
      JSON.stringify(lot.abi, null, 2) + ';\n');
  fs.copyFileSync(path.join(root, 'node_modules/ethers/dist/ethers.min.js'), path.join(root, 'public/ethers.min.js'));
  fs.copyFileSync(path.join(root, 'node_modules/ethers/LICENSE.md'), path.join(root, 'public/ethers-LICENSE.md'));
  console.log('Compiled LotLatch and the local test token. Browser ABI and ethers are ready.');
}
