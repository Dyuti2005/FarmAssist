import { PrismaClient } from '@prisma/client';
import jwt from 'jsonwebtoken';
import fetch from 'node-fetch';
import dotenv from 'dotenv';
dotenv.config();

const prisma = new PrismaClient();
const createdUserIds = [];
const apiUrl = process.env.TEST_API_URL || 'http://localhost:5002';

const assert = (condition, message) => {
    if (!condition) throw new Error(message);
};

async function runTests() {
    console.log("Starting Phase 8D: Buyer Cart tests...\n");

    try {
        const randId = Math.floor(Math.random() * 100000);

        // 1. Setup Data
        const farmerUser = await prisma.user.create({
            data: { name: "Phase 8D Farmer", phone: `91887${randId}`, passwordHash: "dummy", role: "FARMER" }
        });
        createdUserIds.push(farmerUser.id);

        const buyerUser = await prisma.user.create({
            data: { name: "Phase 8D Buyer A", phone: `91998${randId}`, passwordHash: "dummy", role: "BUYER" }
        });
        createdUserIds.push(buyerUser.id);

        const buyer2User = await prisma.user.create({
            data: { name: "Phase 8D Buyer B", phone: `91999${randId}`, passwordHash: "dummy", role: "BUYER" }
        });
        createdUserIds.push(buyer2User.id);

        const productAvail = await prisma.product.create({
            data: { farmer: { connect: { id: farmerUser.id } }, productName: "Premium Corn", quantity: 500, price: 20, unit: "kg", status: "AVAILABLE" }
        });
        const productUnavail = await prisma.product.create({
            data: { farmer: { connect: { id: farmerUser.id } }, productName: "Hidden Corn", quantity: 50, price: 20, unit: "kg", status: "UNAVAILABLE" }
        });

        const jwtSecret = process.env.JWT_SECRET || 'fallback_secret';
        const bToken = jwt.sign({ userId: buyerUser.id, role: "BUYER" }, jwtSecret, { expiresIn: '1h' });
        const b2Token = jwt.sign({ userId: buyer2User.id, role: "BUYER" }, jwtSecret, { expiresIn: '1h' });
        const fToken = jwt.sign({ userId: farmerUser.id, role: "FARMER" }, jwtSecret, { expiresIn: '1h' });

        // TEST BLOCK
        console.log("--- TEST 1: Buyer A Adds AVAILABLE Product to Cart ---");
        let res = await fetch(`${apiUrl}/api/cart`, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${bToken}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ productId: productAvail.id, quantity: 10 })
        });
        let addCheck = await res.json();
        console.log("Cart item created correctly?", addCheck.success === true && addCheck.item.subtotal === 200);
        if (!res.ok || !addCheck.success) {
            throw new Error(`Cart add failed with HTTP ${res.status}: ${JSON.stringify(addCheck)}`);
        }

        console.log("\n--- TEST 2: Validate Cart Retrieval & Calculation ---");
        res = await fetch(`${apiUrl}/api/cart`, { headers: { 'Authorization': `Bearer ${bToken}` } });
        let getCheck = await res.json();
        console.log("Cart contains 1 item?", getCheck.cart.length === 1);
        if (!res.ok || !getCheck.success || !getCheck.cart.length) {
            throw new Error(`Cart retrieval failed with HTTP ${res.status}: ${JSON.stringify(getCheck)}`);
        }
        const productDetailsLoaded = getCheck.cart[0].product.productName === "Premium Corn";
        const stockDetailsLoaded = getCheck.cart[0].product.quantity === 500 && getCheck.cart[0].product.farmer === "Phase 8D Farmer";
        console.log("Cart loads expanded product info?", productDetailsLoaded);
        console.log("Cart loads stock and farmer details?", stockDetailsLoaded);
        assert(productDetailsLoaded && stockDetailsLoaded, "Cart product details are incomplete.");

        console.log("\n--- TEST 2b: Repeated add updates the existing cart entry ---");
        res = await fetch(`${apiUrl}/api/cart`, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${bToken}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ productId: productAvail.id, quantity: 5 })
        });
        let duplicateAddCheck = await res.json();
        res = await fetch(`${apiUrl}/api/cart`, { headers: { 'Authorization': `Bearer ${bToken}` } });
        let repeatedGetCheck = await res.json();
        const repeatedAddCorrect = duplicateAddCheck.success === true && repeatedGetCheck.cart.length === 1 && repeatedGetCheck.cart[0].quantity === 15 && repeatedGetCheck.cart[0].subtotal === 300;
        console.log("Repeated add keeps one row and updates totals?", repeatedAddCorrect);
        assert(repeatedAddCorrect, "Repeated add created an inconsistent cart entry.");

        console.log("\n--- TEST 2c: Concurrent adds do not create duplicate entries ---");
        const concurrentAdds = await Promise.all([5, 5].map((addQuantity) => fetch(`${apiUrl}/api/cart`, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${bToken}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ productId: productAvail.id, quantity: addQuantity })
        })));
        const concurrentResponses = await Promise.all(concurrentAdds.map((response) => response.json()));
        res = await fetch(`${apiUrl}/api/cart`, { headers: { 'Authorization': `Bearer ${bToken}` } });
        const concurrentGetCheck = await res.json();
        const concurrentAddCorrect = concurrentResponses.every((response) => response.success) && concurrentGetCheck.cart.length === 1 && concurrentGetCheck.cart[0].quantity === 25 && concurrentGetCheck.cart[0].subtotal === 500;
        console.log("Concurrent adds merge into one row with correct totals?", concurrentAddCorrect);
        assert(concurrentAddCorrect, "Concurrent adds created duplicate or inconsistent cart entries.");

        console.log("\n--- TEST 3: Validation (Reject Unavailable) ---");
        res = await fetch(`${apiUrl}/api/cart`, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${bToken}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ productId: productUnavail.id, quantity: 5 })
        });
        let blockCheck = await res.json();
        const unavailableRejected = blockCheck.success === false && res.status === 400;
        console.log("UNAVAILABLE product correctly blocked?", unavailableRejected);
        assert(unavailableRejected, "Unavailable product was accepted.");

        console.log("\n--- TEST 4: Validation (Reject Over-Quantity) ---");
        res = await fetch(`${apiUrl}/api/cart`, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${bToken}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ productId: productAvail.id, quantity: 600 }) // Available is 500
        });
        let limitCheck = await res.json();
        const excessiveQuantityRejected = limitCheck.success === false && res.status === 400;
        console.log("Over-quantity rejected?", excessiveQuantityRejected);
        assert(excessiveQuantityRejected, "Excessive cart quantity was accepted.");

        console.log("\n--- TEST 5: Security (Buyer B accesses Buyer A's Cart items) ---");
        res = await fetch(`${apiUrl}/api/cart/${addCheck.item.id}`, {
            method: 'PUT',
            headers: { 'Authorization': `Bearer ${b2Token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ quantity: 20 })
        });
        const crossBuyerBlocked = res.status === 404;
        console.log("Cross-buyer mutation blocked?", crossBuyerBlocked);
        assert(crossBuyerBlocked, "A different buyer could update this cart item.");

        console.log("\n--- TEST 6: Security (Farmer tries to use cart) ---");
        res = await fetch(`${apiUrl}/api/cart`, { headers: { 'Authorization': `Bearer ${fToken}` } });
        const farmerBlocked = res.status === 403;
        console.log("Farmer access to Buyer Cart blocked?", farmerBlocked);
        assert(farmerBlocked, "A farmer accessed the Buyer cart.");

        console.log("\n--- TEST 7: Buyer A Updates Cart Quantity ---");
        res = await fetch(`${apiUrl}/api/cart/${addCheck.item.id}`, {
            method: 'PUT',
            headers: { 'Authorization': `Bearer ${bToken}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ quantity: 20 })
        });
        let updateCheck = await res.json();
        const quantityUpdated = updateCheck.success === true && updateCheck.item.quantity === 20 && updateCheck.item.subtotal === 400;
        console.log("Quantity updated to 20 subtotal 400?", quantityUpdated);
        assert(quantityUpdated, "Cart quantity or subtotal did not update correctly.");

        console.log("\n--- TEST 8: Buyer A Removes Item ---");
        res = await fetch(`${apiUrl}/api/cart/${addCheck.item.id}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${bToken}` }
        });
        const itemRemoved = res.status === 200;
        console.log("Item deleted successfully?", itemRemoved);
        assert(itemRemoved, "Cart item was not removed.");

    } catch (e) {
        console.error("Test failed:", e);
        process.exitCode = 1;
    } finally {
        if (createdUserIds.length > 0) {
            await prisma.cartItem.deleteMany({ where: { buyerId: { in: createdUserIds } } });
            await prisma.product.deleteMany({ where: { farmerId: createdUserIds[0] } });
            await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
        }
        await prisma.$disconnect();
    }
}

runTests();
