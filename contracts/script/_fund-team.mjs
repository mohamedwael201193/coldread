import { readAccounts, accountFrom, fundFrom, bankUqor } from "./deploy-lib.mjs";
const accts = readAccounts();
const dep = await accountFrom(accts.deployer);
console.log("deployer bal uqor", String(await bankUqor(dep.cosmos)));
for (const a of process.argv.slice(2)) {
  const r = await fundFrom(dep, a, 700000n);
  console.log("funded", a, r?.transactionHash ?? r?.hash ?? JSON.stringify(r).slice(0,80));
}
