import hre from "hardhat";

async function main() {
  const flashFund = await hre.viem.deployContract("FlashFundInvoice");

  console.log(`FlashFundInvoice muvaffaqiyatli yuklandi. Kontrakt manzili: ${flashFund.address}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});