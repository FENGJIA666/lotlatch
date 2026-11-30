import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Contract, ContractFactory, Interface, JsonRpcProvider, Wallet, formatEther, formatUnits,
  getCreateAddress, keccak256, parseEther, parseUnits } from 'ethers';
import { compileContract, root } from './contract-build.mjs';

const RPC = 'https://rpc-test.qday.info';
const TOKEN = '0x456569838f1d43009A91ebA4263147Afd7233483';
const chainId = 44005;
const price = parseUnits('0.25', 6);
const tokenAbi = [
  'function balanceOf(address) view returns (uint256)', 'function symbol() view returns (string)',
  'function decimals() view returns (uint8)', 'function transfer(address,uint256) returns (bool)',
  'function approve(address,uint256) returns (bool)',
  'event Transfer(address indexed from,address indexed to,uint256 value)'
];
const artifact = compileContract('contracts/LotLatch.sol', 'LotLatch');
const iface = new Interface(artifact.abi);
const publicProof = path.join(root, 'public', 'aevum-proof.json');
const refundProofFile = path.join(root, 'public', 'aevum-refund.json');
const provider = new JsonRpcProvider(RPC);
provider.pollingInterval = 1250;
const token = new Contract(TOKEN,tokenAbi,provider);
function assert(condition,message) { if (!condition) throw new Error(message); }
function equals(a,b) { return a.toLowerCase() === b.toLowerCase(); }
function events(receipt,contractInterface,address,name) {
  return receipt.logs.filter(log => equals(log.address,address)).map(log => contractInterface.parseLog(log))
    .filter(event => event?.name === name).map(event => event.args);
}
async function network() {
  const [n,s,d] = await Promise.all([provider.getNetwork(),token.symbol(),token.decimals()]);
  assert(n.chainId === BigInt(chainId) && s === 'tUSD8' && d === 6n,'Aevum currency or chain mismatch.');
}
function save(file,data) {
  fs.writeFileSync(file + '.tmp',JSON.stringify(data,null,2) + '\n',{mode:0o600});
  fs.renameSync(file + '.tmp',file);
}
async function verify(proof) {
  assert(proof.chainId === chainId && equals(proof.token,TOKEN),'Wrong network or currency in evidence.');
  const latch = new Contract(proof.contract,artifact.abi,provider);
  const [deploy,create,first,settlement,lot,boundToken,creation] = await Promise.all([
    ...[proof.deployTx,proof.createTx,proof.firstPledgeTx,proof.settlementTx].map(h => provider.getTransactionReceipt(h)),
    latch.getLot(proof.lotId), latch.token(), provider.getTransaction(proof.deployTx)
  ]);
  assert([deploy,create,first,settlement].every(receipt => receipt && receipt.status === 1),'Missing successful transaction.');
  const deployment = await new ContractFactory(artifact.abi,artifact.bytecode).getDeployTransaction(TOKEN);
  assert(creation?.to === null && equals(creation.data,deployment.data),'Deployed program differs from the published source.');
  assert(equals(deploy.contractAddress,proof.contract) && equals(boundToken,TOKEN),'Contract or token mismatch.');
  assert(new Set([proof.createTx,proof.firstPledgeTx,proof.settlementTx]).size === 3,'Distinct transaction hashes required.');
  const created = events(create,iface,proof.contract,'LotCreated')[0];
  const initial = events(first,iface,proof.contract,'UnitsPledged')[0];
  const final = events(settlement,iface,proof.contract,'UnitsPledged')[0];
  const paid = events(settlement,iface,proof.contract,'LotSettled')[0];
  const transfers = events(settlement,token.interface,TOKEN,'Transfer');
  const id = BigInt(proof.lotId);
  for (const event of [created,initial,final,paid]) assert(event?.lotId === id,'Missing or incorrect lot event.');
  assert(equals(created.supplier,proof.supplier) && equals(paid.supplier,proof.supplier) &&
    equals(lot.supplier,proof.supplier),'Supplier mismatch.');
  assert(lot.settled && lot.unitPrice === BigInt(proof.unitPrice) && lot.targetUnits === BigInt(proof.targetUnits) &&
    lot.pledgedUnits === lot.targetUnits && paid.amount === lot.unitPrice * lot.targetUnits,'Settlement mismatch.');
  assert(initial.units + final.units === lot.targetUnits && !equals(initial.buyer,final.buyer) &&
    initial.amount === lot.unitPrice * initial.units && final.amount === lot.unitPrice * final.units,'Buyer commitments mismatch.');
  const firstTransfers = events(first,token.interface,TOKEN,'Transfer');
  assert(firstTransfers.some(t => equals(t.from,initial.buyer) && equals(t.to,proof.contract) && t.value === initial.amount) &&
    transfers.some(t => equals(t.from,final.buyer) && equals(t.to,proof.contract) && t.value === final.amount),
    'Missing official tUSD8 buyer contributions.');
  assert(transfers.some(t => equals(t.from,proof.contract) && equals(t.to,proof.supplier) && t.value === paid.amount),
    'Missing matching official tUSD8 supplier transfer in final transaction.');
  assert(settlement.blockNumber === proof.settlementBlock,'Settlement block mismatch.');
  console.log('Verified two buyers, an exactly filled lot and an atomic supplier transfer of ' +
    formatUnits(paid.amount,6) + ' tUSD8. https://explorer-test.qday.info/tx/' + settlement.hash);
}
function setupWallets() {
  const dir = path.join(os.homedir(),'.local','share','lotlatch-aevum');
  fs.mkdirSync(dir,{recursive:true,mode:0o700});
  const wallets = ['sponsor','buyer','supplier'].map(role => {
    const filename = path.join(dir,role + '.key');
    if (!fs.existsSync(filename)) fs.writeFileSync(filename,Wallet.createRandom().privateKey,{flag:'wx',mode:0o600});
    return new Wallet(fs.readFileSync(filename,'utf8').trim(),provider);
  });
  return {dir,wallets};
}
function sender(journalFile,journal) {
  // A signed transaction is journaled before broadcast. Resuming reuses its hash
  // and nonce, so an interrupted run cannot deploy or pay twice.
  return async function send(label,signer,request) {
    if (!journal[label]) {
      const draft = await signer.populateTransaction(await request());
      const signed = await signer.signTransaction(draft);
      journal[label] = {hash:keccak256(signed),signed,nonce:draft.nonce};
      save(journalFile,journal);
    }
    const {hash,signed} = journal[label];
    let receipt = await provider.getTransactionReceipt(hash);
    if (!receipt) {
      if (!await provider.getTransaction(hash)) await provider.broadcastTransaction(signed);
      receipt = await provider.waitForTransaction(hash,1,120000);
    }
    assert(receipt?.status === 1,label + ' did not produce a successful receipt.');
    console.log(label + ' ' + receipt.hash);
    return receipt;
  };
}
async function verifyRefund(first,proof) {
  assert(proof.chainId === chainId && equals(proof.contract,first.contract) && equals(proof.token,TOKEN) &&
    equals(proof.buyer,first.supplier) && proof.lotId !== first.lotId,'Invalid refund evidence references.');
  const latch = new Contract(proof.contract,artifact.abi,provider);
  const [opened,pledged,refunded,lot,remaining] = await Promise.all([
    ...[proof.createTx,proof.pledgeTx,proof.refundTx].map(hash => provider.getTransactionReceipt(hash)),
    latch.getLot(proof.lotId),latch.unitsOf(proof.lotId,proof.buyer)
  ]);
  assert([opened,pledged,refunded].every(x => x?.status === 1 && equals(x.to,proof.contract)) &&
    [opened.hash,pledged.hash,refunded.hash].every((hash,i,all) => all.indexOf(hash) === i),'Missing distinct successful refund receipts.');
  const id = BigInt(proof.lotId);
  const createdEvent = events(opened,iface,proof.contract,'LotCreated')[0];
  const pledgeEvent = events(pledged,iface,proof.contract,'UnitsPledged')[0];
  const refundEvent = events(refunded,iface,proof.contract,'BuyerRefunded')[0];
  assert([createdEvent,pledgeEvent,refundEvent].every(e => e?.lotId === id),'Wrong refund lot ID.');
  const units = BigInt(proof.units);
  const value = BigInt(proof.amount);
  assert(units > 0n && value > 0n && pledgeEvent.units === units && refundEvent.units === units &&
    pledgeEvent.amount === value && refundEvent.amount === value && value === lot.unitPrice * units &&
    equals(pledgeEvent.buyer,proof.buyer) && equals(refundEvent.buyer,proof.buyer) &&
    equals(pledged.from,proof.buyer) && equals(refunded.from,proof.buyer),'Refund buyer or amount mismatch.');
  const transfersIn = events(pledged,token.interface,TOKEN,'Transfer');
  const transfersOut = events(refunded,token.interface,TOKEN,'Transfer');
  assert(transfersIn.some(e => equals(e.from,proof.buyer) && equals(e.to,proof.contract) && e.value === value) &&
    transfersOut.some(e => equals(e.from,proof.contract) && equals(e.to,proof.buyer) && e.value === value),
    'Missing matching official tUSD8 deposits or refunds.');
  const [before,after] = await Promise.all([provider.getBlock(pledged.blockHash),provider.getBlock(refunded.blockHash)]);
  assert(!lot.settled && lot.pledgedUnits < lot.targetUnits && remaining === 0n && before.timestamp < lot.deadline &&
    after.timestamp >= lot.deadline && BigInt(proof.deadline) === lot.deadline &&
    proof.refundBlock === refunded.blockNumber,'Cutoff, lot state or refund block mismatch.');
  console.log('Verified a self-claimed refund of ' + formatUnits(value,6) +
    ' tUSD8 in a block at or after the cutoff. https://explorer-test.qday.info/tx/' + refunded.hash);
}
async function runRefund(first) {
  if (fs.existsSync(refundProofFile))
    return verifyRefund(first,JSON.parse(fs.readFileSync(refundProofFile,'utf8')));
  const {dir,wallets:[sponsor,,buyer]} = setupWallets();
  assert(equals(buyer.address,first.supplier),'Switch to the dedicated wallets used for the original settlement.');
  const journalFile = path.join(dir,'refund-transactions.json');
  const journal = fs.existsSync(journalFile) ? JSON.parse(fs.readFileSync(journalFile,'utf8')) : {};
  const send = sender(journalFile,journal);
  const latch = new Contract(first.contract,artifact.abi,provider);
  await send('refundBuyerGas',sponsor,async () => ({to:buyer.address,value:parseEther('0.003')}));
  await send('refundApproval',buyer,() => token.approve.populateTransaction(first.contract,price));

  let attempt = 1;
  let opened, lotId, lot, pledgeKey;
  for (;;) {
    const openKey = 'refundOpen' + attempt;
    const wasOpen = Boolean(journal[openKey]);
    pledgeKey = 'refundPledge' + attempt;
    opened = await send(openKey,sponsor,async () => latch.createLot.populateTransaction(
      sponsor.address,'Riverside co-op / mixed case cutoff',price,12,(await provider.getBlock('latest')).timestamp + 90));
    lotId = events(opened,iface,first.contract,'LotCreated')[0].lotId;
    lot = await latch.getLot(lotId);
    const recorded = journal[pledgeKey];
    const priorReceipt = recorded && await provider.getTransactionReceipt(recorded.hash);
    if (priorReceipt?.status === 1) break;
    if (recorded && !priorReceipt) break;
    if ((await provider.getBlock('latest')).timestamp < lot.deadline) break;
    // A previously opened lot can expire during an interruption before the
    // buyer has paid. Its empty share can be retried with the same token funds.
    assert(wasOpen,'The new lot expired before the contribution could be signed. Rerun refund to open a fresh lot.');
    assert((await latch.unitsOf(lotId,buyer.address)) === 0n,'A prior contribution requires inspection.');
    attempt++;
  }
  const pledged = await send(pledgeKey,buyer,() => latch.pledge.populateTransaction(lotId,1));
  const stopAt = Date.now() + 15 * 60 * 1000;
  console.log('Waiting for Aevum block time to reach ' + new Date(Number(lot.deadline)*1000).toISOString());
  while ((await provider.getBlock('latest')).timestamp < lot.deadline) {
    assert(Date.now() < stopAt,'Aevum block time has not yet reached the cutoff. Rerun refund to resume.');
    await new Promise(resolve => setTimeout(resolve,3000));
  }
  const refunded = await send('refundClaim' + attempt,buyer,() => latch.refund.populateTransaction(lotId));
  const proof = {chainId,token:TOKEN,contract:first.contract,lotId:String(lotId),buyer:buyer.address,units:1,
    amount:String(price),deadline:Number(lot.deadline),createTx:opened.hash,pledgeTx:pledged.hash,
    refundTx:refunded.hash,refundBlock:refunded.blockNumber};
  await verifyRefund(first,proof);
  save(refundProofFile,proof);
  fs.chmodSync(refundProofFile,0o644);
  console.log('Saved public/aevum-refund.json.');
}
async function run(command) {
  if (!['status','run','verify','refund','verify-refund'].includes(command))
    throw new Error('Use status, run, verify, refund or verify-refund.');
  await network();
  if (command === 'verify') return verify(JSON.parse(fs.readFileSync(publicProof,'utf8')));
  if (command === 'refund' || command === 'verify-refund') {
    const first = JSON.parse(fs.readFileSync(publicProof,'utf8'));
    await verify(first);
    if (command === 'verify-refund') return verifyRefund(first,JSON.parse(fs.readFileSync(refundProofFile,'utf8')));
    return runRefund(first);
  }
  const {dir,wallets:[sponsor,buyer,supplier]} = setupWallets();
  const [gas,stable] = await Promise.all([provider.getBalance(sponsor.address),token.balanceOf(sponsor.address)]);
  console.log('Dedicated testnet faucet address ' + sponsor.address + ' holds ' + formatEther(gas) +
    ' tQDAY and ' + formatUnits(stable,6) + ' tUSD8.');
  if (command === 'status') return;

  const journalFile = path.join(dir,'demo-transactions.json');
  const journal = fs.existsSync(journalFile) ? JSON.parse(fs.readFileSync(journalFile,'utf8')) : {};
  if (!Object.keys(journal).length) {
    assert(gas >= parseEther('0.02') && stable >= price * 3n,
      'Claim at least 0.02 tQDAY and 0.75 tUSD8 from the public Aevum faucet, then rerun.');
  }
  const send = sender(journalFile,journal);
  const factory = new ContractFactory(artifact.abi,artifact.bytecode,sponsor);
  const deployment = await send('deploy',sponsor,() => factory.getDeployTransaction(TOKEN));
  const address = getCreateAddress({from:sponsor.address,nonce:journal.deploy.nonce});
  assert(equals(address,deployment.contractAddress),'Deployment address mismatch.');
  const latch = new Contract(address,artifact.abi,provider);
  assert(equals(await latch.token(),TOKEN),'Deployment is bound to a different token.');
  const manifestPath = path.join(root,'public','deployment.json');
  save(manifestPath,{chainId,contractAddress:address});
  fs.chmodSync(manifestPath,0o644);
  await send('buyerGas',sponsor,async () => ({to:buyer.address,value:parseEther('0.006')}));
  await send('buyerTokens',sponsor,() => token.transfer.populateTransaction(buyer.address,price));
  const opened = await send('open',sponsor,async () => latch.createLot.populateTransaction(
    supplier.address,'Riverside co-op / oat milk cases',price,3,(await provider.getBlock('latest')).timestamp + 7 * 86400));
  const lotId = events(opened,iface,address,'LotCreated')[0].lotId;
  await send('firstApproval',sponsor,() => token.approve.populateTransaction(address,price * 2n));
  const first = await send('firstPledge',sponsor,() => latch.pledge.populateTransaction(lotId,2));
  await send('lastApproval',buyer,() => token.approve.populateTransaction(address,price));
  const last = await send('settlement',buyer,() => latch.pledge.populateTransaction(lotId,1));
  const proof = { chainId, token:TOKEN, contract:address, supplier:supplier.address, lotId:String(lotId),
    unitPrice:String(price), targetUnits:3, deployTx:deployment.hash, createTx:opened.hash,
    firstPledgeTx:first.hash, settlementTx:last.hash, settlementBlock:last.blockNumber };
  await verify(proof);
  save(publicProof,proof);
  fs.chmodSync(publicProof,0o644);
  console.log('Published local evidence file public/aevum-proof.json.');
}
try { await run(process.argv[2] || 'status'); }
catch (error) { console.error(error.shortMessage || error.message); process.exitCode = 1; }
finally { provider.destroy(); }
