// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

contract FlashFundInvoice {
    // Platforma admini (FlashFund) manzili
    address public admin;

    // Invoys holatlari
    enum Status { PENDING, FUNDING_OPEN, FUNDED, REPAID }

    // Invoys strukturasi
    struct Invoice {
        uint256 id;
        uint256 amount;           // Invoysning umumiy summasi
        uint256 fundedAmount;     // Yig'ilgan sarmoya
        uint256 maturityDate;     // To'lov muddati
        Status status;            // Joriy holati
        address payable business; // Biznes egasining hamyoni
    }

    // Barcha invoyslarni saqlash xotirasi (ID orqali)
    mapping(uint256 => Invoice) public invoices;
    
    // Investorlarning qaysi invoysga qancha pul kiritganini saqlash (Qismli egalik)
    mapping(uint256 => mapping(address => uint256)) public investorBalances;

    constructor() {
        // Kontraktni tarmoqqa yuklagan odam avtomatik Admin bo'ladi
        admin = msg.sender;
    }

    modifier onlyAdmin() {
        require(msg.sender == admin, "Faqat Admin bajarishi mumkin");
        _;
    }

    // 1. Admin tomonidan tekshirilgan invoysni blokcheynga joylash
    function createInvoice(uint256 _id, uint256 _amount, uint256 _maturityDate, address payable _business) external onlyAdmin {
        require(invoices[_id].id == 0, "Invoys allaqachon mavjud");
        
        invoices[_id] = Invoice({
            id: _id,
            amount: _amount,
            fundedAmount: 0,
            maturityDate: _maturityDate,
            status: Status.FUNDING_OPEN,
            business: _business
        });
    }

    // 2. Investorlar tomonidan sarmoya kiritish
    function fundInvoice(uint256 _id) external payable {
        Invoice storage inv = invoices[_id];
        
        require(inv.status == Status.FUNDING_OPEN, "Sarmoya qabul qilish yopiq");
        require(msg.value > 0, "Nol qiymat yuborib bo'lmaydi");
        require(inv.fundedAmount + msg.value <= inv.amount, "Invoys summasidan oshib ketdi");

        // Investorning ulushini yozib qo'yish
        investorBalances[_id][msg.sender] += msg.value;
        inv.fundedAmount += msg.value;

        // Agar kerakli pul yig'ilsa, holatni o'zgartirib, pulni darhol biznesga tashlab berish
        if (inv.fundedAmount == inv.amount) {
            inv.status = Status.FUNDED;
            inv.business.transfer(inv.amount);
        }
    }

    // 3. Qarzdor (Debtor) tomonidan qarzni qaytarish
    function repayInvoice(uint256 _id) external payable {
        Invoice storage inv = invoices[_id];
        
        require(inv.status == Status.FUNDED, "Invoys to'liq moliyalashtirilmagan");
        require(msg.value == inv.amount, "Qarz summasi xato kiritildi"); 

        // Qarz qaytdi, holat yopildi
        inv.status = Status.REPAID;
    }

    // 4. Investorlarning o'z pullarini foydasi bilan yechib olishi (Pull Pattern for safety)
    function claimFunds(uint256 _id) external {
        Invoice storage inv = invoices[_id];
        require(inv.status == Status.REPAID, "Qarz hali qaytarilmagan");
        
        uint256 investedAmount = investorBalances[_id][msg.sender];
        require(investedAmount > 0, "Siz sarmoya kiritmagansiz");

        // Investor balansini nolga tushiramiz (Reentrancy attackdan himoya)
        investorBalances[_id][msg.sender] = 0;

        // MVP uchun hozircha o'z pulini qaytarib olish. (Foyda qo'shish formulasi shu yerga ulanadi)
        payable(msg.sender).transfer(investedAmount);
    }
}