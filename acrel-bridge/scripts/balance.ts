// FILE: scripts/balance.ts
import 'dotenv/config'
import axios from 'axios';
import * as fs from 'fs';
import * as path from 'path';


// Config (read from env or fallback)
const ACREL_LOGIN_URL = process.env.ACREL_LOGIN_URL || 'https://iot.acrel-eem.com/basic/prepayment/app/appUserLogin';
const ACREL_METER_LIST_URL = process.env.ACREL_METER_LIST_URL || 'https://iot.acrel-eem.com/basic/prepayment/app/appProjectMeterList';
const ACREL_USERNAME = process.env.ACREL_USERNAME;
const ACREL_PASSWORD_HASHED = process.env.ACREL_PASSWORD_HASHED;
const OUTPUT_FILE = process.env.BALANCE_OUTPUT_FILE || path.join(process.cwd(), 'meter_data.txt');


async function getAcrelToken() {
if (!ACREL_USERNAME || !ACREL_PASSWORD_HASHED) throw new Error('ACREL_USERNAME or ACREL_PASSWORD_HASHED not set');
const res = await axios.post(ACREL_LOGIN_URL, { username: ACREL_USERNAME, password: ACREL_PASSWORD_HASHED, type: '0' }, { headers: { 'Content-Type': 'application/json' } });
if (res?.data?.success !== '1' || !res.data.data) throw new Error('Login failed: ' + JSON.stringify(res.data));
return res.data.data as string;
}


function formatMeterData(meterList: any[]) {
const header = `| User Information | Meter Details | Current Status |
`;
const divider = `| :--- | :--- | :--- |
`;
let tableContent = '';
for (const item of meterList) {
const user_info = `**${item?.ownerName || ''}** <br> \`${item?.roomNo || ''}\``;
const meter_details = `**Meter SN:** \`${item?.meterSn || ''}\` <br> **Meter ID:** \`${item?.id || ''}\``;
const current_status = `**Balance:** \`${item?.balance || ''}\` <br> **Consumption:** \`${item?.EPI || ''}\` kWh`;
tableContent += `| ${user_info} | ${meter_details} | ${current_status} |
`;
}
return header + divider + tableContent;
}


async function main() {
try {
const token = await getAcrelToken();
const payload = { keyword: '', projectId: process.env.ACREL_PROJECT_ID || '3763', energyId: '1', pageSize: 20, pageIndex: 1 };
const res = await axios.post(ACREL_METER_LIST_URL, payload, { headers: { 'Content-Type': 'application/json', token } });
console.log(`
📡 Meter List Response: ${res.status} | ${JSON.stringify(res.data)}`);
const res_data = res.data;
if (res_data?.success === '1' && res_data?.data && Array.isArray(res_data.data.list)) {
const meter_list = res_data.data.list;
const formatted_text = `### Acrel Meter List for 'Zulu apartment'


` + formatMeterData(meter_list);
fs.writeFileSync(OUTPUT_FILE, formatted_text, { encoding: 'utf-8' });
console.log(`
✅ Successfully updated '${OUTPUT_FILE}' with the latest meter data.`);
} else {
console.error('❌ Error: Failed to fetch the meter list. The API response was not in the expected format.');
console.error('Full response data:', res_data);
}
} catch (e: any) {
console.error('❌ An error occurred:', e.message || e);
}
}


if (require.main === module) {
main();
}