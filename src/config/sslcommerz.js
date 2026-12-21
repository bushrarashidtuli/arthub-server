
const SSLCommerzPayment = require("sslcommerz-lts");

const storeId = process.env.SSLCOMMERZ_STORE_ID;
const storePassword = process.env.SSLCOMMERZ_STORE_PASSWORD;

if (!storeId || !storePassword) {
  throw new Error("SSLCommerz credentials are missing from environment variables.");
}

const sslcommerz = new SSLCommerzPayment(
  storeId,
  storePassword,
  true // Sandbox mode
);

module.exports = sslcommerz;
