// FILE: scripts/simulate_payments.js
const axios = require('axios');


// Webhook endpoint (matches the running Nest port)
const WEBHOOK_URL = process.env.WEBHOOK_URL || 'http://localhost:4000/payment-webhook';


const payload = {
transaction_id: 'TUHYGTY76473',
meter_no: '25051309630004',
amount: 30,
msisdn: '254799319838'
};


axios.post(WEBHOOK_URL, payload, { headers: { 'Content-Type': 'application/json' } })
.then(res => {
console.log('Status Code:', res.status);
console.log('Response:', res.data);
})
.catch(err => {
if (err.response) {
console.error('Status:', err.response.status, 'Data:', err.response.data);
} else {
console.error('Error:', err.message);
}
});