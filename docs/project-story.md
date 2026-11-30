# LotLatch

A café has shelf space for three cases of coffee. Its roaster sells twelve at a time. LotLatch lets the café reserve its three cases alongside orders from neighbouring shops. When the twelfth case is reserved, the supplier gets one payment for the whole lot.

Buying groups already combine small orders to meet wholesale minimums. Open Food Network helps buyers assemble complete batches. Wholesaler Honest to Goodness describes the coordinator who collects orders and pays on behalf of the group. LotLatch connects those two jobs. Each shop chooses its quantity, sees the supplier and cutoff, and commits its own share. [Open Food Network group buying](https://guide.openfoodnetwork.org/basic-features/products-1/group-buy-for-bulk-ordering) · [Honest to Goodness buying groups](https://goodness.com.au/buying-groups-faqs/)

In the browser rehearsal, nine cases are reserved at 2.50 tUSD8 apiece. The last café commits 7.50 tUSD8 for three cases. That final reservation releases all 30 tUSD8 to the roaster in the same transaction. A second lot reaches its cutoff with cases still open. A merchant claims 5 tUSD8 for its two cases, and every other contributor can claim independently.

The Solidity contract fixes the supplier, price, quantity and deadline when a lot opens. Its payment flow is designed for the official tUSD8 test token on QDay Aevum. [Watch the one-minute browser rehearsal](../public/demo.mp4).
