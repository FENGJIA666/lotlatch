import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import ganache from 'ganache';
import { BrowserProvider, ContractFactory, MaxUint256, ZeroAddress } from 'ethers';
import { compileContract } from '../scripts/contract-build.mjs';

const SCALE = 1_000_000n;
let chain, provider, organizer, buyerA, buyerB, supplier, token, latch, latchAddress;
async function mine(call) { return (await call).wait(); }
async function deadline(offset = 3600) {
  const block = await chain.request({ method: 'eth_getBlockByNumber', params: ['latest', false] });
  return Number(BigInt(block.timestamp)) + offset;
}
async function open(price, target, expiry) {
  await mine(latch.createLot(supplier.address, 'Oat milk · 6 cartons', price, target, expiry ?? await deadline()));
  return latch.lotCount();
}
async function setTime(unixSeconds) {
  await chain.request({ method: 'evm_setTime', params: [unixSeconds * 1000] });
  await chain.request({ method: 'evm_mine', params: [] });
}
before(async () => {
  chain = ganache.provider({ chain: { chainId: 31337 }, logging: { quiet: true } });
  provider = new BrowserProvider(chain, undefined, { pollingInterval: 15, cacheTimeout: -1 });
  [organizer, buyerA, buyerB, supplier] = await Promise.all([0,1,2,3].map(i => provider.getSigner(i)));
  const mock = compileContract('test/TestUSD8.sol', 'TestUSD8');
  token = await new ContractFactory(mock.abi, mock.bytecode, organizer).deploy();
  await token.waitForDeployment();
  const lot = compileContract('contracts/LotLatch.sol', 'LotLatch');
  latch = await new ContractFactory(lot.abi, lot.bytecode, organizer).deploy(await token.getAddress());
  await latch.waitForDeployment();
  latchAddress = await latch.getAddress();
  for (const buyer of [buyerA, buyerB]) await mine(token.mint(buyer.address, 20n * SCALE));
});
after(async () => { if (provider) provider.destroy(); if (chain) await chain.disconnect(); });

test('terms, fixed token, lot identity and six-decimal arithmetic', async () => {
  assert.equal(await latch.token(), await token.getAddress());
  assert.equal(await token.decimals(), 6n);
  const expiry = await deadline();
  const valid = [supplier.address, 'Lot', 10n, 2, expiry];
  for (const [index, value] of [[0,ZeroAddress],[0,latchAddress],[0,await token.getAddress()],
    [1,''],[1,'é'.repeat(61)],[2,0n],[2,MaxUint256],[3,0],[4,1]]) {
    const args = [...valid]; args[index] = value;
    await assert.rejects(latch.createLot.staticCall(...args));
  }
  await assert.rejects(latch.getLot(0));
  const id = await open(123456n, 4, expiry);
  const lot = await latch.getLot(id);
  assert.equal(lot.unitPrice, 123456n);
  assert.equal(lot.supplier, supplier.address);
  assert.equal(lot.organizer, organizer.address);
  assert.equal(lot.deadline, BigInt(expiry));
  assert.equal(lot.targetUnits, 4n);
});

test('a full lot pays the fixed supplier exactly once in the last buyer transaction', async () => {
  const price = 170001n;
  const id = await open(price, 5);
  const start = await token.balanceOf(supplier.address);
  await assert.rejects(latch.connect(buyerA).pledge.staticCall(id, 0));
  await assert.rejects(latch.connect(buyerA).pledge.staticCall(id, 1)); // approval required
  await mine(token.connect(buyerA).approve(latchAddress, 3n * price));
  await mine(latch.connect(buyerA).pledge(id, 1));
  await mine(latch.connect(buyerA).pledge(id, 2));
  assert.equal(await latch.unitsOf(id, buyerA.address), 3n);
  assert.equal((await latch.getLot(id)).pledgedUnits, 3n);
  assert.equal(await token.balanceOf(supplier.address), start);
  assert.equal(await token.balanceOf(latchAddress), 3n * price);
  assert.equal(await token.allowance(buyerA.address,latchAddress), 0n);
  await assert.rejects(latch.connect(buyerB).pledge.staticCall(id, 3));
  await assert.rejects(latch.connect(buyerA).refund.staticCall(id));
  await mine(token.connect(buyerB).approve(latchAddress, 2n * price));
  const receipt = await mine(latch.connect(buyerB).pledge(id, 2));
  const event = receipt.logs.map(log => latch.interface.parseLog(log)).find(log => log?.name === 'LotSettled');
  assert.equal(event.args.lotId,id);
  assert.equal(event.args.supplier,supplier.address);
  assert.equal(event.args.amount,5n * price);
  assert.equal((await latch.getLot(id)).settled, true);
  assert.equal(await token.balanceOf(supplier.address), start + 5n * price);
  assert.equal(await token.balanceOf(latchAddress), 0n);
  await assert.rejects(latch.connect(buyerA).refund.staticCall(id));
  await assert.rejects(latch.connect(buyerA).pledge.staticCall(id, 1));
});

test('at the deadline, each buyer recovers only their own unfilled order once', async () => {
  const expiry = await deadline(1000);
  const id = await open(SCALE, 5, expiry);
  const other = await open(1n, 8, expiry + 1000);
  const a = await token.balanceOf(buyerA.address);
  const b = await token.balanceOf(buyerB.address);
  const s = await token.balanceOf(supplier.address);
  await mine(token.connect(buyerA).approve(latchAddress, 2n * SCALE + 1n));
  await mine(token.connect(buyerB).approve(latchAddress, SCALE));
  await mine(latch.connect(buyerA).pledge(other, 1));
  await mine(latch.connect(buyerA).pledge(id, 2));
  await mine(latch.connect(buyerB).pledge(id, 1));
  await setTime(expiry);
  await assert.rejects(latch.connect(buyerA).pledge.staticCall(id, 1));
  await assert.rejects(latch.connect(organizer).refund.staticCall(id));
  await mine(latch.connect(buyerB).refund(id));
  assert.equal(await token.balanceOf(buyerB.address), b);
  assert.equal(await latch.unitsOf(id,buyerB.address),0n);
  await assert.rejects(latch.connect(buyerB).refund.staticCall(id));
  await mine(latch.connect(buyerA).refund(id));
  assert.equal(await token.balanceOf(buyerA.address), a - 1n);
  assert.equal(await token.balanceOf(supplier.address), s);
  assert.equal(await token.balanceOf(latchAddress), 1n);
  assert.equal((await latch.getLot(id)).pledgedUnits,3n);
  assert.equal((await latch.getLot(id)).settled,false);
  assert.equal(await latch.unitsOf(other,buyerA.address),1n);
});
