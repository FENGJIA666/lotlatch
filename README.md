# LotLatch

A café needs three cases of coffee. Its wholesaler sells twelve at a time. With LotLatch, nearby merchants reserve the cases they can use and the last reservation pays the supplier for the whole order. If the lot closes short, each merchant can claim its own contribution.

Try the [purchasing desk](https://fengjia666.github.io/lotlatch/) or watch the [one-minute captioned demo](https://fengjia666.github.io/lotlatch/demo.mp4). The recording follows the guided browser rehearsal. The project story explains how the last three cases turn twelve individual units into one supplier payment. [Project story](https://fengjia666.github.io/lotlatch/story.html) · [Video in this repository](public/demo.mp4) · [Live presentation guide](docs/demo.md)

## Try a group order

From the repository root, serve the included application with Python 3.

```sh
python3 -m http.server 8080 --bind 127.0.0.1 --directory public
```

Open [the purchasing desk](http://127.0.0.1:8080). Choose **Guided demo** to try three cases without a wallet.

| Case | Your action | What to look for |
| --- | --- | --- |
| Last three cases | Reserve the three remaining cases at 2.50 tUSD8 each. | Your 7.50 tUSD8 completes the 12-case order. The activity list shows 30 tUSD8 paid to North Pier Roasters. |
| Quantity guard | Ask for four cases when only three remain. | The desk shows the available quantity and preserves the earlier commitments. |
| Refund after cutoff | As Garden Kiosk, claim the contribution for two cases. | The desk returns 5 tUSD8 to that buyer. Switch to Depot Coffee to see its separate entitlement. |

## Why this payment exists

In group buying, a coordinator can face two different totals: the units buyers want and the minimum the supplier will ship. Open Food Network documents how buying groups combine small orders into a bulk quantity. Wholesale supplier Honest to Goodness explains how a group coordinator collects orders and arranges payment. LotLatch connects those two jobs by settling all contributions when the group reaches the supplier's fixed quantity. [Open Food Network buying guide](https://guide.openfoodnetwork.org/basic-features/products-1/group-buy-for-bulk-ordering) · [Honest to Goodness buying-group FAQ](https://goodness.com.au/buying-groups-faqs/)

## How settlement works

```mermaid
flowchart LR
    Desk["Purchasing desk"] -->|read lot| RPC["Aevum RPC"]
    Desk -->|create, reserve, refund| Wallet["Merchant wallet"]
    Wallet -->|sign transaction| Lot["LotLatch contract"]
    RPC --> Lot
    Lot -->|collect each share| Token["Official tUSD8"]
    Token -->|full lot| Supplier["Supplier"]
    Token -->|expired lot, buyer claim| Buyer["Contributing buyer"]
```

The organizer fixes the payee, unit price, target quantity and deadline when creating a lot. Each buyer signs its own commitment. The final buyer's transaction collects the last share and transfers the entire balance due on that lot to its supplier. An unfilled lot accepts claims from the cutoff timestamp onward. Each successful claim clears that buyer's refundable units for that lot.

The static client uses ethers for wallet requests and RPC reads. Its guided cases run in browser memory. The live workflow uses Solidity 0.8.30, Aevum chain **44005**, and the official six-decimal **tUSD8** at `0x456569838f1d43009A91ebA4263147Afd7233483`. The wallet pays gas in tQDAY. [Contract source](contracts/LotLatch.sol) · [Browser wallet integration](public/wallet.js) · [Official network and currency details](https://qday.io/builder-challenge)

### Contract interface and receipts

| Call | Inputs or output | Receipt to inspect |
| --- | --- | --- |
| `createLot(supplier, label, unitPrice, targetUnits, deadline)` | Price uses millionths of one tUSD8. Quantity is a positive whole number. Deadline is Unix seconds. | `LotCreated` identifies the lot, organizer and supplier. |
| `pledge(lotId, units)` | The buyer grants a tUSD8 allowance, then commits units. The UI requests exactly the amount required when the existing allowance is insufficient. | `UnitsPledged` records buyer, units and amount. A filling pledge adds `LotSettled` and an official tUSD8 `Transfer` from the contract to the supplier. |
| `refund(lotId)` | Each contributing buyer calls once for its own share of an expired, unfilled lot. | `BuyerRefunded` records units and amount. The tUSD8 `Transfer` identifies the receiving wallet. |
| `getLot(lotId)`, `unitsOf(lotId, buyer)` | Inspect fixed terms, cumulative commitments, settlement state and buyer units. | Read-only calls. On an expired lot, the buyer's units drop to zero after a refund. The lot's aggregate keeps its original committed count. |

### Reproduce the contract checks

Tested with Node.js 22.16 and npm 10.9. The compiler targets the Paris EVM with optimization enabled at 200 runs. Ganache provides a local chain and a six-decimal test token for repeatable checks.

```sh
npm ci
npm run compile
npm test
```

The three local tests passed. They check fixed terms and integer arithmetic, a complete order with one supplier payout, and buyer-specific refunds at the cutoff. Assertions cover insufficient allowance, excess quantity, repeat claims and separation between lots. [Executable checks](test/settlement.test.mjs)

### Aevum Testnet

In the purchasing desk, select **Aevum testnet → Check network** to read the public chain and tUSD8 metadata. This preview's [deployment manifest](public/deployment.json) has an empty contract address. Public settlement and refund receipts are pending.

To reproduce the small, two-buyer testnet order, use the dedicated wallets created by the status command. Their keys stay outside the repository. Fund the printed sponsor address with at least 0.02 tQDAY and 0.75 tUSD8. You can transfer test tokens from an already funded Aevum wallet. The web faucet opens with **Connect Wallet** and lists Ethereum mainnet eligibility conditions for connected wallets. Verified QDay Discord members can also enter `/faucet` with the sponsor's address in the official `#faucet` channel. [Web faucet](https://faucet.qday.info/en) · [QDay funding FAQ and Discord link](https://qday.io/builder-challenge)

```sh
node scripts/chain-aevum.mjs status
# After the test funds arrive:
node scripts/chain-aevum.mjs run
node scripts/chain-aevum.mjs verify
node scripts/chain-aevum.mjs refund
node scripts/chain-aevum.mjs verify-refund
```

The run creates a lot for three cases at 0.25 tUSD8 each and splits the commitment across two buyers. It writes the deployment manifest and saves verified hashes in `public/aevum-proof.json`. The read-only verifier compares creation code against the compiled source, validates the two buyer transfers and matches the supplier's 0.75 tUSD8 transfer to the final pledge receipt.

The refund command uses the same wallets to open a second, 12-case lot, commit one case and wait for the cutoff. It saves `public/aevum-refund.json` after verifying the buyer's 0.25 tUSD8 claim. The read-only refund check compares the deposit and return transfers, the timestamps of their blocks and the buyer's remaining claim. Both verifiers print explorer links to the matching transactions. [Proof runner](scripts/chain-aevum.mjs) · [Aevum explorer](https://explorer-test.qday.info)

After deployment, open the contract address in Aevum's Blockscout explorer and select source verification with standard JSON input. Upload `build/LotLatch.standard-input.json` from `npm run compile`, choose compiler `v0.8.30+commit.73712a01` and select `contracts/LotLatch.sol:LotLatch`.

## From demo to pilot

The first pilot would follow one distributor's recurring order with an existing buying group. Merchants agree on the supplier and delivery terms off-chain. The contract handles test-token payment at the quantity threshold, while the supplier handles fulfillment. We would measure the share of lots that fill, the time the coordinator spends reconciling payments and how many buyers return for a second order. Reusable lot templates and an accounting export would give the distributor a reason to bring the next group on board.

Original LotLatch software is available under the [MIT license](LICENSE). The [dependency notices](NOTICE.md) credit the packages used to build and run it. [Aevum Builder Challenge](https://qday.io/builder-challenge) · [DoraHacks event](https://dorahacks.io/hackathon/qday/detail)
