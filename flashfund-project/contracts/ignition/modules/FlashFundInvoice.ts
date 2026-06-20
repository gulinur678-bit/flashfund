import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

export default buildModule("FlashFundInvoiceModule", (m) => {
  const flashFundInvoice = m.contract("FlashFundInvoice");

  return { flashFundInvoice };
});
