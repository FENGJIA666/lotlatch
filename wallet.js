import { ethers } from "./ethers.min.js";
import { lotAbi } from "./contract.js";

const chainId = 44005;
const rpc = "https://rpc-test.qday.info";
const explorer = "https://explorer-test.qday.info";
const token = "0x456569838f1d43009A91ebA4263147Afd7233483";
const faucet = "https://faucet.qday.info/en";
const erc20 = [
  "function allowance(address,address) view returns(uint256)",
  "function balanceOf(address) view returns(uint256)",
  "function approve(address,uint256) returns(bool)",
  "function decimals() view returns(uint8)",
  "function symbol() view returns(string)",
];
const reader = new ethers.JsonRpcProvider(rpc);
let account = "";
let config;
const callbacks = new Set();

export const getAccount = () => account;
export async function getNetworkInfo() {
  if (!config) {
    const response = await fetch(
      new URL("./deployment.json", import.meta.url),
      { cache: "no-store" },
    );
    if (!response.ok)
      throw Error(
        "Deployment details could not be loaded. Refresh to try again.",
      );
    const manifest = await response.json();
    if (manifest.chainId !== chainId)
      throw Error("This deployment needs the Aevum Testnet manifest.");
    const contractAddress = manifest.contractAddress
      ? ethers.getAddress(manifest.contractAddress)
      : "";
    config = { chainId, contractAddress, explorer, token, faucet };
  }
  return config;
}

export async function probeNetwork() {
  const currency = new ethers.Contract(token, erc20, reader);
  const [network, block, symbol, decimals] = await Promise.all([
    reader.getNetwork(),
    reader.getBlockNumber(),
    currency.symbol(),
    currency.decimals(),
  ]);
  if (
    network.chainId !== BigInt(chainId) ||
    symbol !== "tUSD8" ||
    decimals !== 6n
  )
    throw Error(
      "The endpoint did not match the competition network and token.",
    );
  return {
    block,
    symbol,
    decimals: Number(decimals),
    url: explorer + "/block/" + block,
  };
}

function notifyChange() {
  for (const cb of callbacks) cb(account);
}
function updateAccounts(accounts) {
  account = accounts.length ? ethers.getAddress(accounts[0]) : "";
  notifyChange();
}
if (window.ethereum?.on) {
  window.ethereum.on("accountsChanged", updateAccounts);
  window.ethereum.on("chainChanged", () => {
    account = "";
    notifyChange();
  });
}
export function onWalletChange(cb) {
  callbacks.add(cb);
  return () => callbacks.delete(cb);
}

async function connectWallet() {
  const injected = window.ethereum;
  if (!injected)
    throw Error(
      "Open this page in a browser with an EVM wallet to use Aevum Testnet.",
    );
  const target = ethers.toBeHex(chainId);
  if (
    BigInt(await injected.request({ method: "eth_chainId" })) !==
    BigInt(chainId)
  ) {
    try {
      await injected.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: target }],
      });
    } catch (err) {
      if (Number(err.code) !== 4902) throw err;
      await injected.request({
        method: "wallet_addEthereumChain",
        params: [
          {
            chainId: target,
            chainName: "QDay Aevum Testnet",
            nativeCurrency: {
              name: "Test QDAY",
              symbol: "tQDAY",
              decimals: 18,
            },
            rpcUrls: [rpc],
            blockExplorerUrls: [explorer],
          },
        ],
      });
      if (
        BigInt(await injected.request({ method: "eth_chainId" })) !==
        BigInt(chainId)
      )
        await injected.request({
          method: "wallet_switchEthereumChain",
          params: [{ chainId: target }],
        });
    }
  }
  const list = await injected.request({ method: "eth_requestAccounts" });
  if (!list.length)
    throw Error("Choose an account in your wallet and reconnect.");
  if (
    BigInt(await injected.request({ method: "eth_chainId" })) !==
    BigInt(chainId)
  )
    throw Error("Switch your wallet to Aevum Testnet before continuing.");
  const selected = ethers.getAddress(list[0]);
  if (account !== selected) updateAccounts([selected]);
  return selected;
}

const messages = {
  InvalidTerms: "Check the supplier, lot terms and closing time.",
  UnknownLot: "This lot number has not been created.",
  LotClosed: "This lot has closed. Refresh to see its final state.",
  InvalidQuantity:
    "Choose a whole number of units within the lot’s remaining capacity.",
  RefundUnavailable: "This wallet has no refundable contribution to this lot.",
  TokenTransferFailed:
    "The token transfer could not be completed. Check your balance and allowance.",
};
function friendly(error) {
  if (error.code === "ACTION_REJECTED" || Number(error.code) === 4001)
    return Error(
      "The wallet request was declined. You can try again when ready.",
    );
  if (error.code === "INSUFFICIENT_FUNDS")
    return Error("Claim tQDAY from the faucet to cover testnet gas.");
  if (error.revert?.name && messages[error.revert.name])
    return Error(messages[error.revert.name]);
  if (error.code === "CALL_EXCEPTION")
    return Error(
      "The contract declined this action. Refresh the lot and check your wallet balance.",
    );
  if (
    ["NETWORK_ERROR", "SERVER_ERROR", "TIMEOUT", "UNKNOWN_ERROR"].includes(
      error.code,
    )
  )
    return Error(
      "The network or wallet could not finish this request. Check your wallet activity before retrying.",
    );
  return Error(
    error.shortMessage ||
      error.message ||
      "This request could not be completed.",
  );
}
export async function connect() {
  try {
    return await connectWallet();
  } catch (error) {
    throw friendly(error);
  }
}

async function contract(runner) {
  const { contractAddress } = await getNetworkInfo();
  if (!contractAddress)
    throw Error(
      "The LotLatch contract address will appear here after deployment. The browser rehearsal is ready.",
    );
  const lot = new ethers.Contract(contractAddress, lotAbi, runner);
  if (ethers.getAddress(await lot.token()) !== token)
    throw Error("The deployment does not use the official tUSD8 token.");
  return lot;
}
function positiveInt(input, max) {
  const s = String(input);
  if (!/^[1-9][0-9]*$/.test(s) || BigInt(s) > max)
    throw Error("Enter a positive whole number in range.");
  return BigInt(s);
}
const idValue = (id) => positiveInt(id, ethers.MaxUint256);
const unitsValue = (units) => positiveInt(units, 4294967295n);

export async function readLot(id) {
  try {
    const lotId = idValue(id);
    const lot = await contract(reader);
    const owner = account;
    const [data, units] = await Promise.all([
      lot.getLot(lotId),
      owner ? lot.unitsOf(lotId, owner) : 0n,
    ]);
    return {
      id: lotId.toString(),
      organizer: data.organizer,
      supplier: data.supplier,
      label: data.label,
      unitPrice: ethers.formatUnits(data.unitPrice, 6),
      targetUnits: Number(data.targetUnits),
      pledgedUnits: Number(data.pledgedUnits),
      deadline: Number(data.deadline),
      settled: data.settled,
      ownUnits: Number(units),
      account: owner,
    };
  } catch (error) {
    throw friendly(error);
  }
}

async function writeContext() {
  const address = await connect();
  const signer = await new ethers.BrowserProvider(window.ethereum).getSigner(
    address,
  );
  const lot = await contract(signer);
  return { lot, signer, address };
}
async function confirmed(tx) {
  try {
    return await tx.wait(1, 120000);
  } catch (error) {
    if (
      error.code === "TRANSACTION_REPLACED" &&
      !error.cancelled &&
      error.receipt?.status === 1
    )
      return error.receipt;
    if (error.receipt?.status === 0)
      throw Error(
        "This transaction reverted. Refresh to inspect the lot before trying again.",
      );
    throw Error(
      "Confirm this transaction in your wallet before retrying: " +
        explorer +
        "/tx/" +
        tx.hash,
    );
  }
}
// Keep a broadcast hash across reloads so a retry can recover the original receipt.
const memoryPending = new Map();
function pendingValue(key) {
  try {
    return localStorage.getItem(key) || memoryPending.get(key);
  } catch {
    return memoryPending.get(key);
  }
}
function savePending(key, value) {
  if (value) memoryPending.set(key, value);
  else memoryPending.delete(key);
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  } catch {
    /* Per-tab recovery still works. */
  }
}
async function sendOnce(lot, address, action, detail, submit) {
  const key = ["lotlatch-v1", chainId, lot.target, address, action].join("/");
  const previous = pendingValue(key);
  if (previous) {
    const saved = JSON.parse(previous);
    const receipt = await reader.getTransactionReceipt(saved.hash);
    if (!receipt) {
      if (
        saved.nonce !== undefined &&
        (await reader.getTransactionCount(address)) > saved.nonce
      ) {
        savePending(key, "");
        throw Error(
          "Your wallet replaced an earlier transaction. Check wallet activity and refresh the lot before trying again.",
        );
      }
      throw Error(
        "Your earlier transaction is pending. Check its status or manage it in your wallet: " +
          explorer +
          "/tx/" +
          saved.hash,
      );
    }
    savePending(key, "");
    if (receipt.status === 0)
      throw Error(
        "The earlier transaction reverted. Refresh the lot before trying again.",
      );
    if (saved.detail !== detail)
      throw Error(
        "An earlier action already confirmed. Refresh the lot before signing: " +
          explorer +
          "/tx/" +
          saved.hash,
      );
    return receipt;
  }
  const [activeChain, accounts] = await Promise.all([
    window.ethereum.request({ method: "eth_chainId" }),
    window.ethereum.request({ method: "eth_accounts" }),
  ]);
  if (
    BigInt(activeChain) !== BigInt(chainId) ||
    accounts[0]?.toLowerCase() !== address.toLowerCase()
  )
    throw Error(
      "Your active wallet changed. Reconnect to Aevum Testnet and review the lot.",
    );
  const tx = await submit();
  savePending(key, JSON.stringify({ hash: tx.hash, nonce: tx.nonce, detail }));
  const receipt = await confirmed(tx);
  savePending(key, "");
  return receipt;
}

function txResult(id, receipt) {
  return {
    id: String(id),
    hash: receipt.hash,
    url: explorer + "/tx/" + receipt.hash,
  };
}

export async function createLot({
  supplier,
  label,
  unitPrice,
  targetUnits,
  deadline,
}) {
  try {
    const recipient = ethers.getAddress(supplier);
    const name = String(label).trim();
    if (!name.length || new TextEncoder().encode(name).length > 120)
      throw Error("Use a lot name of 1–120 UTF-8 bytes.");
    if (!/^\d+(\.\d{1,6})?$/.test(String(unitPrice)))
      throw Error("Use up to six decimal places for the tUSD8 unit price.");
    const price = ethers.parseUnits(String(unitPrice), 6);
    if (price <= 0n) throw Error("Use a unit price greater than zero.");
    const target = unitsValue(targetUnits);
    if (
      !Number.isSafeInteger(Number(deadline)) ||
      Number(deadline) <= Date.now() / 1000
    )
      throw Error("Choose a future closing time.");
    const { lot, address } = await writeContext();
    const terms = JSON.stringify([
      recipient,
      name,
      price.toString(),
      target.toString(),
      Number(deadline),
    ]);
    const receipt = await sendOnce(lot, address, "create", terms, () =>
      lot.createLot(recipient, name, price, target, Number(deadline)),
    );
    const events = receipt.logs
      .filter((log) => log.address.toLowerCase() === lot.target.toLowerCase())
      .map((log) => lot.interface.parseLog(log));
    const created = events.find((event) => event?.name === "LotCreated");
    if (!created)
      throw Error(
        "Inspect the creation receipt in your wallet to find the new lot number.",
      );
    return txResult(created.args.lotId, receipt);
  } catch (error) {
    throw friendly(error);
  }
}

export async function pledge(id, units, onStatus = () => {}) {
  try {
    const lotId = idValue(id),
      count = unitsValue(units);
    const { lot, signer, address } = await writeContext();
    const currency = new ethers.Contract(token, erc20, signer);
    const data = await lot.getLot(lotId);
    if (data.settled || count > data.targetUnits - data.pledgedUnits)
      throw Error(
        "There are fewer units available. Refresh the lot and choose your quantity.",
      );
    if (data.deadline <= BigInt(Math.floor(Date.now() / 1000)))
      throw Error("This lot has reached its cutoff.");
    const amount = data.unitPrice * count;
    if ((await currency.balanceOf(address)) < amount)
      throw Error("Claim more tUSD8 from the faucet to cover these units.");
    if ((await currency.allowance(address, lot.target)) < amount) {
      onStatus(
        "Approve " + ethers.formatUnits(amount, 6) + " tUSD8 in your wallet.",
      );
      await sendOnce(lot, address, "approve", amount.toString(), () =>
        currency.approve(lot.target, amount),
      );
    }
    onStatus("Confirm your reservation in your wallet.");
    return txResult(
      lotId,
      await sendOnce(lot, address, "pledge/" + lotId, count.toString(), () =>
        lot.pledge(lotId, count),
      ),
    );
  } catch (error) {
    throw friendly(error);
  }
}
export async function refund(id) {
  try {
    const lotId = idValue(id);
    const { lot, address } = await writeContext();
    return txResult(
      lotId,
      await sendOnce(lot, address, "refund/" + lotId, "refund", () =>
        lot.refund(lotId),
      ),
    );
  } catch (error) {
    throw friendly(error);
  }
}
