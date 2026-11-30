# LotLatch

A wholesaler wants a full order. A neighbourhood shop wants just the cases it can sell. LotLatch lets several shops reserve their own quantities and gives the supplier one payment when the last case is claimed.

On QDay Aevum Testnet, two buyers filled a three-unit lot priced at 0.25 tUSD8 per unit. The first buyer reserved two units for 0.50 tUSD8. The second reserved the last unit for 0.25. In that same transaction, the contract transferred all 0.75 tUSD8 to the named supplier. The receipt shows both the last buyer’s contribution and the supplier’s payment. [Open settled lot 1](https://fengjia666.github.io/lotlatch/?lot=1) · [Supplier payment receipt](https://explorer-test.qday.info/tx/0x29afa143acea3c3327084a647c55399f06abf4a8065daeafc36edcc6edcf09ef)

A second lot reached its cutoff with units still available. The buyer who had committed one unit claimed its 0.25 tUSD8 back. The refund receipt shows the test tokens moving from the contract to that buyer’s wallet. [Open refund lot 2](https://fengjia666.github.io/lotlatch/?lot=2) · [Buyer refund receipt](https://explorer-test.qday.info/tx/0x06c381f32c9786b8a927b033b6c19532c6a9b717bec787a0d346266933f40cce)

Buying groups already combine small orders to reach wholesale minimums. Open Food Network helps groups assemble complete batches, and Honest to Goodness describes the coordinator who collects orders and pays the wholesaler. LotLatch lets each shop commit funds directly against the same supplier, price, quantity and deadline. [Open Food Network group buying](https://guide.openfoodnetwork.org/basic-features/products-1/group-buy-for-bulk-ordering) · [Honest to Goodness buying groups](https://goodness.com.au/buying-groups-faqs/)

[Purchasing desk](https://fengjia666.github.io/lotlatch/) · [Watch the demo](https://fengjia666.github.io/lotlatch/demo.mp4)
