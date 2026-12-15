// Comprehensive Age-Group Adult Literacy Syllabus (3 Age Groups x 3 Subjects x 8 Chapters = 72 Chapters)
// Each chapter has 4 rich teaching slides + 5 completely unique, non-repeating quiz questions.

export const SUBJECT_LIST = [
  { code: 'READING_WRITING', label: { en: 'Reading & Writing', kn: 'ಓದು ಮತ್ತು ಬರಹ', hi: 'पढ़ना और लिखना', ta: 'வாசிப்பு & எழுத்து', te: 'చదవడం & రాయడం', mr: 'वाचन आणि लेखन' } },
  { code: 'NUMERACY', label: { en: 'Basic Maths & Money', kn: 'ಗಣಿತ ಮತ್ತು ಹಣ', hi: 'गणित और पैसे', ta: 'கணிதம் & பணம்', te: 'గణితం & డబ్బు', mr: 'गणित आणि पैसे' } },
  { code: 'DIGITAL_PHONE', label: { en: 'Digital & Phone', kn: 'ಡಿಜಿಟಲ್ ಮತ್ತು ಫೋನ್', hi: 'डिजिटल और फोन', ta: 'டிஜிட்டல் & போன்', te: 'డిజిటల్ & ఫోన్', mr: 'डिजिटल आणि फोन' } },
];

const AGE_CURRICULA = {
  '18-35': {
    READING_WRITING: [
      { title: 'Job Application & Rental Agreement Fields', callout: 'Name • DOB • Signature', rules: ['Fill Name in BLOCK letters', 'Check Monthly Rent & Deposit', 'Read Notice Period before signing'], example: 'Rental form: "Rent ₹4,500 | Deposit ₹10,000 | Notice 1 Month".', trap: 'Never sign a blank rental or job form.' },
      { title: 'Payslip & Offer-Letter Terms', callout: 'Gross • Deductions • Net Pay', rules: ['Gross = Total earned before cuts', 'Net Pay = Actual cash in bank', 'PF/ESI = Your safety benefits'], example: 'Payslip shows Gross ₹15,000 − PF ₹1,200 = Net ₹13,800.', trap: 'Always keep a photo of your monthly payslip.' },
      { title: 'Bus / Metro Route Boards & City Signage', callout: 'PF 2 • EXPRESS • EXIT', rules: ['Check Platform (PF) number', 'Express skips small stops', 'Follow green EXIT arrows'], example: 'Board says "PF 3 — 500D MAJESTIC" — board at Platform 3.', trap: 'Check direction before boarding so you do not travel the opposite way.' },
      { title: 'Courier & Delivery Address Forms', callout: 'House No • Landmark • PIN', rules: ['Write 6-digit PIN code clearly', 'Add a nearby Landmark', 'Include active mobile number'], example: 'Address: "#14, Near Water Tank, Hosahalli, PIN 560098".', trap: 'Wrong PIN code delays your parcel or bank card.' },
      { title: 'Workplace Safety Notices', callout: 'HELMET • DANGER • FIRST AID', rules: ['Yellow = Wear safety gear', 'Red = High voltage / Stay back', 'Green Cross = First Aid'], example: 'Gate sign: "Safety Shoes Mandatory" — wear boots before entering.', trap: 'Never ignore electrical or chemical warning signs.' },
      { title: 'Digital Form English & Regional Keywords', callout: 'Submit • Cancel • Upload', rules: ['Submit = Send form', 'Cancel = Go back without saving', 'Upload = Attach photo/PDF'], example: 'Tap the green "Submit" button only after checking all fields.', trap: 'Do not tap "Delete" or "Reset" by mistake.' },
      { title: 'Medical Prescription Basics (1-0-1, EXP)', callout: '1-0-1 • After Food • EXP', rules: ['1-0-1 = Morning & Night', 'EXP = Expiry Date', 'OPD = Doctor Room'], example: 'Strip says "1-0-1 After Food | EXP 09/2027".', trap: 'Never take medicine past its EXP date.' },
      { title: 'Bank KYC & Account Opening Forms', callout: 'A/C No • Aadhaar • Nominee', rules: ['Link Aadhaar & mobile number', 'Add a family Nominee', 'Use one consistent signature'], example: 'KYC form asks for Aadhaar + 2 passport photos.', trap: 'Only submit KYC at your official bank branch.' },
    ],
    NUMERACY: [
      { title: 'Salary Breakdown (Gross vs Take-Home)', callout: 'Gross − Cuts = Net Pay', rules: ['Count basic pay + overtime', 'Subtract PF/advance', 'Verify Net Pay in bank SMS'], example: '₹14,000 + ₹1,500 OT − ₹500 advance = ₹15,000.', trap: 'Track overtime hours in a small notebook.' },
      { title: 'Daily Expense Tracking', callout: 'Income − Expenses = Savings', rules: ['Note travel, tea & food daily', 'Add weekly total', 'Spot small leaks'], example: '₹60/day tea & snacks = ₹1,800/month!', trap: 'Small daily spends add up fast.' },
      { title: 'UPI & Shop Change Calculation', callout: '₹500 − ₹335 = ₹165', rules: ['Count up from bill to note', '₹335 + ₹15 = ₹350', '₹350 + ₹150 = ₹500'], example: 'Pay ₹500 for ₹335 groceries → ₹165 change back.', trap: 'Count your change before leaving the counter.' },
      { title: 'Weights & Unit Pricing (250g, 500g, 1kg)', callout: '1 kg = 1000 g • ½ kg = 500 g', rules: ['500g costs half of 1kg', '250g costs one-fourth', '1 Litre = 1000 ml'], example: 'If 1 kg rice = ₹60, 500g = ₹30 and 250g = ₹15.', trap: 'Check Net Wt on ₹10 packets before comparing.' },
      { title: 'Simple EMI vs Flat Interest Traps', callout: '₹2/₹100/mo = 24%/yr!', rules: ['Check total interest over 12 months', 'Compare bank loan vs private lender', 'Ask for written EMI schedule'], example: '₹10,000 at ₹2/month costs ₹2,400/year in interest!', trap: 'Avoid instant loan apps with hidden daily fees.' },
      { title: 'Rent & Utility Bill Splitting', callout: 'Total ÷ Roommates = Share', rules: ['Add Rent + Water + Power', 'Divide equally by people', 'Save payment screenshot'], example: '₹6,000 total ÷ 3 friends = ₹2,000 each.', trap: 'Always confirm meter reading before paying.' },
      { title: 'Savings Goal Math', callout: '₹200/wk × 50 wks = ₹10,000', rules: ['Set a weekly target', 'Move savings on payday first', 'Use RD or SHG account'], example: 'Saving ₹500/month builds ₹6,000 in 1 year.', trap: 'Do not wait until month-end to save.' },
      { title: 'Bank Passbook Credit & Debit Checks', callout: 'CR (+) • DR (−) • BAL', rules: ['CR = Money added', 'DR = Money spent/withdrawn', 'BAL = Current balance'], example: 'BAL ₹2,000 + CR ₹3,000 − DR ₹1,200 = ₹3,800.', trap: 'Report any unknown DR entry immediately.' },
    ],
    DIGITAL_PHONE: [
      { title: 'UPI QR Verification & PIN Safety', callout: 'PIN = ONLY FOR SENDING', rules: ['Scan merchant QR', 'Verify shop name', 'NEVER enter PIN to receive money'], example: 'Caller asks for PIN to send you ₹500 → SCAM! Hang up.', trap: 'Entering UPI PIN always deducts money.' },
      { title: 'Spotting Fake Job & Loan Scams', callout: '🚫 NO FEE FOR JOBS', rules: ['Real jobs never ask for registration fee', 'Ignore "Earn ₹5,000/day" WhatsApp tasks', 'Call 1930 if scammed'], example: 'Message: "Pay ₹499 to unlock job" → Delete & block.', trap: 'Never share Aadhaar/bank details on unknown links.' },
      { title: 'Strong PIN, Password & OTP Hygiene', callout: 'OTP = STRICTLY SECRET', rules: ['Never use 1234 or birth year', 'Never share 4/6-digit OTP', 'Banks never ask OTP on phone'], example: 'Caller says "Tell OTP to stop card block" → Hang up.', trap: 'One OTP gives scammers full access.' },
      { title: 'Reading Authentic Bank SMS Alerts', callout: 'Sender: SBIINB / HDFCBK', rules: ['Check short sender ID', 'Read Credited vs Debited', 'Verify inside your bank app'], example: 'Fake screenshot is not proof—check your own SMS.', trap: 'Ignore bank SMS from normal 10-digit mobile numbers.' },
      { title: 'Using DigiLocker & PDF Documents', callout: 'Aadhaar • PAN • Driving Licence', rules: ['Keep digital copies safe', 'Lock app with 6-digit PIN', 'Share only when needed'], example: 'Show DigiLocker Aadhaar at train/exam centers.', trap: 'Always keep phone screen lock ON.' },
      { title: 'Safe Online Shopping & COD Checks', callout: 'Check Seller • Open-Box COD', rules: ['Use trusted apps only', 'Check return policy', 'Verify item before paying COD'], example: 'Never pay upfront via unknown WhatsApp links.', trap: 'Fake courier SMS asking ₹5 for redelivery is a scam.' },
      { title: 'Emergency Helplines (112, 108, 1930)', callout: '112 • 108 • 1930', rules: ['112 = Police / Fire / Emergency', '108 = Ambulance', '1930 = Cyber Fraud Helpline'], example: 'Save 112 and 1930 on speed dial.', trap: 'Call 1930 within 1 hour of any online fraud.' },
      { title: 'Managing Phone Storage & Data', callout: 'Clear Cache • Wi-Fi Updates', rules: ['Delete duplicate forwarded videos', 'Update apps on Wi-Fi', 'Keep 2GB free space'], example: 'Clearing WhatsApp media frees gigabytes safely.', trap: 'Never install "Cleaner" apps from popup ads.' },
    ],
  },
  '36-55': {
    READING_WRITING: [
      { title: 'School Circulars, Exam Dates & Report Cards', callout: 'PTM • Exam Date • Attendance %', rules: ['Check Date & Time at top', 'Read Teacher Remarks', 'Sign & return slip on time'], example: 'Circular: "PTM Saturday 10 AM — Bring Report Card".', trap: 'Do not miss scholarship or exam form deadlines.' },
      { title: 'Household Electricity, Water & Gas Bills', callout: 'Due Date • Units • Total Payable', rules: ['Locate Due Date in bold', 'Check Units Consumed', 'Pay before Due Date to avoid fine'], example: 'Bill: "Units 72 | Due 18th | Total ₹420".', trap: 'Late payment adds penalty next month.' },
      { title: 'Ration Card & Welfare Scheme Notices', callout: 'Rice • Wheat • Sugar • DBT', rules: ['Check family member names', 'Verify monthly grain quota', 'DBT goes straight to bank'], example: 'Ration slip: "Rice 15kg | Wheat 5kg | ₹0".', trap: 'Never pay middlemen for free government schemes.' },
      { title: 'Grocery Packaging (MRP, Net Wt, Best Before)', callout: 'MRP ₹50 • Net Wt 500g', rules: ['Never pay above MRP', 'Check Net Wt', 'Check Best Before date'], example: 'Oil pouch: "1 Litre | MRP ₹135 | Best Before 06/2027".', trap: 'Smaller ₹10 packs often cost more per kilo.' },
      { title: 'Bank Deposit & Withdrawal Slips', callout: 'Date • A/C No • Amount in Words', rules: ['Write Date & A/C No clearly', 'Write Amount in numbers & words', 'Keep stamped counterfoil'], example: '₹1,000 → "One Thousand Rupees Only".', trap: 'Never sign a blank slip.' },
      { title: 'Clinic Prescriptions & Lab Token Slips', callout: 'Token #14 • 1-0-1 • Fasting', rules: ['Wait for your Token Number', '1-0-1 = Morning & Night', 'Fasting = Empty stomach test'], example: 'Blood test slip says "Fasting 8 AM" — drink only water.', trap: 'Always check medicine expiry date.' },
      { title: 'Writing Your Full Address & Contact Card', callout: 'Name • House No • Village • Phone', rules: ['Write clearly in block letters', 'Keep a copy in purse', 'Match Aadhaar address'], example: 'Useful for school, bank, and hospital forms.', trap: 'Double-check 10-digit phone number.' },
      { title: 'Property & Tax Receipt Fields', callout: 'Receipt No • Assessment • Paid', rules: ['Check Receipt Number & Date', 'Verify Owner Name', 'File receipts in one folder'], example: 'Panchayat tax receipt confirms paid status for the year.', trap: 'Never pay cash without a printed/signed receipt.' },
    ],
    NUMERACY: [
      { title: 'Monthly Household Budget Allocation', callout: 'Needs • Bills • Family Savings', rules: ['List total monthly income', 'Allocate food, school & bills first', 'Keep emergency savings'], example: '₹18,000 income − ₹14,500 needs = ₹3,500 saved.', trap: 'Avoid borrowing for regular monthly groceries.' },
      { title: 'Bulk vs Loose Grocery Price Comparison', callout: '1 kg ₹40 vs 250g ₹15', rules: ['Multiply 250g price × 4', 'Compare with 1 kg price', 'Buy bulk for non-perishables'], example: '4 × ₹15 = ₹60/kg vs ₹40/kg bulk → Save ₹20/kg!', trap: 'Only buy bulk if it will not spoil.' },
      { title: 'Shop Margin & Profit Calculation', callout: 'Selling − Cost = Profit', rules: ['Subtract buying cost from selling price', 'Include transport cost', 'Track daily profit'], example: 'Bought for ₹400, transport ₹30, sold for ₹550 → ₹120 profit.', trap: 'Do not mix household cash with shop cash.' },
      { title: 'Calculating Exact Change on ₹500 / ₹2000', callout: '₹500 − ₹285 = ₹215', rules: ['Round up to nearest ₹100', '₹285 + ₹15 = ₹300', '₹300 + ₹200 = ₹500 → ₹215'], example: 'Bill ₹285, paid ₹500 → ₹215 change.', trap: 'Count notes flat one by one.' },
      { title: 'Kitchen Weights & Cooking Proportions', callout: '1 kg = 1000 g • ½ kg = 500 g', rules: ['250g = Quarter kilo', '500g = Half kilo', '500ml = Half litre'], example: 'Recipe for 10 people doubles the 5-person measure.', trap: 'Check digital scale starts at 0.000.' },
      { title: 'Utility Bill Unit Calculation', callout: 'New Reading − Old Reading = Units', rules: ['Subtract last month reading', 'Multiply by unit rate', 'Check fixed charges'], example: 'Reading 1450 − 1380 = 70 units.', trap: 'Switch off geysers/motors to cut high bills.' },
      { title: 'Recurring Deposit (RD) vs Chit/Loan Math', callout: 'Bank RD grows safely', rules: ['Bank RD earns guaranteed interest', 'Private chits carry default risk', 'Check SHG loan rates'], example: '₹1,000/month RD for 12 months = ₹12,000 + interest.', trap: 'Never invest in unregistered high-return schemes.' },
      { title: 'Reconciling Bank Passbook Entries', callout: 'CR (+) • DR (−) • Balance', rules: ['Update passbook monthly', 'Match every ATM/UPI debit', 'Verify DBT credits'], example: 'Confirm school scholarship or subsidy arrived.', trap: 'Report missing deposits within 7 days.' },
    ],
    DIGITAL_PHONE: [
      { title: 'Paying Electricity & Gas Bills via UPI', callout: 'Consumer No → Verify Name → Pay', rules: ['Use official UPI/bill app', 'Enter Consumer Number', 'Confirm household name'], example: 'Pay ₹420 bill from home in 30 seconds.', trap: 'Save the payment receipt screenshot.' },
      { title: 'Verifying School & Vendor WhatsApp Links', callout: 'Check Sender Before Tapping', rules: ['Never tap unknown .apk files', 'Verify fee links with school', 'Ignore forwarded prize links'], example: 'Call school office before paying fees to a new number.', trap: 'Scammers clone profile photos.' },
      { title: 'Spotting Fake "Power Cut" & "KYC" Scams', callout: '🚫 NEVER CALL BACK SCAM SMS', rules: ['Electricity board never threatens tonight cut', 'Banks never ask KYC on phone', 'Call 1930 to report'], example: 'SMS: "Power cut at 9 PM, call 98xxx" → SCAM!', trap: 'Never install AnyDesk or TeamViewer.' },
      { title: 'Saving Family, Medical & School Contacts', callout: 'ICE • Doctor • School', rules: ['Save with clear names + emoji', 'Add Doctor & Ambulance 108', 'Back up contacts'], example: 'Save "Dr. Sharma Clinic" for quick calling.', trap: 'Keep emergency numbers reachable.' },
      { title: 'Real vs Fake Payment Screenshots', callout: 'Check YOUR SMS / Soundbox', rules: ['Never trust buyer’s phone screen alone', 'Wait for your own SMS/Soundbox', 'Check transaction history'], example: 'Customer shows screenshot but no SMS arrived → wait!', trap: 'Fake UPI apps generate fake green ticks.' },
      { title: 'Protecting Family Bank OTPs', callout: 'OTP = NEVER SHARE', rules: ['Keep OTP secret even from callers', 'Turn on SMS alerts', 'Use separate PINs'], example: 'Bank staff never need your OTP.', trap: 'Sharing OTP empties savings.' },
      { title: 'Booking Doctor & Gas Cylinder by Phone', callout: 'IVR: Press 1 • Save Booking ID', rules: ['Use official IVR gas number', 'Note 6-digit booking ID', 'Confirm delivery date'], example: 'Book LPG cylinder in 1 minute via missed call.', trap: 'Pay only the printed bill amount on delivery.' },
      { title: 'Organizing Family IDs Digitally', callout: 'DigiLocker • PDF Folder', rules: ['Store Aadhaar, PAN & ration card', 'Keep vaccination/medical PDFs', 'Lock phone with PIN'], example: 'Share clean PDFs when needed.', trap: 'Do not send ID photos to unknown groups.' },
    ],
  },
  '55+': {
    READING_WRITING: [
      { title: 'Large-Print Medicine Strip Reading (1-0-1, EXP)', callout: '1-0-1 • After Food • EXP', rules: ['1-0-1 = 1 Morning, 1 Night', 'Before/After Food matters', 'Check EXP month/year'], example: 'BP tablet: "1-0-0 Before Breakfast | EXP 11/2027".', trap: 'Never take expired tablets or mix up morning/night doses.' },
      { title: 'Hospital OPD & Department Signs', callout: 'OPD • LAB • PHARMACY • EXIT', rules: ['OPD = Doctor Consultation', 'LAB = Blood/Urine Test', 'PHARMACY = Medicine Counter'], example: 'Follow arrows to "OPD Room 4" with your token.', trap: 'Ask receptionist if a room number changed.' },
      { title: 'Pension Passbook & Senior FD Slips', callout: 'Pension CR • Maturity Date', rules: ['Check monthly pension credit', 'Note Senior FD maturity date', 'Keep passbook updated'], example: 'Passbook: "01/12/2026 CR Pension ₹3,000".', trap: 'Submit annual Life Certificate (Jeevan Pramaan) on time.' },
      { title: 'Aadhaar, Voter ID & Health Card Fields', callout: 'Name • DOB • ID Number', rules: ['Check spelling of your name', 'Verify Date of Birth', 'Keep laminated copy'], example: 'Health card gives free/subsidized checkups at empanelled hospitals.', trap: 'Never hand original IDs to strangers.' },
      { title: 'Bus Stop, Platform & Destination Boards', callout: 'PF 1 • BUS 204 • STOP', rules: ['Match first letter of your town', 'Check Platform number', 'Ask conductor to confirm'], example: 'Look for bold town name on front windshield.', trap: 'Do not board moving buses.' },
      { title: 'Home Address & Emergency Contact Card', callout: 'Name • Home • Son/Daughter Phone', rules: ['Write your name & address clearly', 'Add 2 family phone numbers', 'Keep inside pocket/purse'], example: 'Helps anyone assist you immediately if needed.', trap: 'Update card if family phone changes.' },
      { title: 'Utility Bill Due-Date Reading', callout: 'Due Date • Total Amount', rules: ['Find Due Date in bold box', 'Check Total Payable', 'Pay before due date'], example: 'Electricity bill due 20th — pay 2 days early.', trap: 'Avoid late fees.' },
      { title: 'Official Government Pension Letters', callout: 'PPO No • Bank A/C • Date', rules: ['PPO = Pension Payment Order', 'Verify bank account last 4 digits', 'Keep letter in safe file'], example: 'PPO number is needed for all pension inquiries.', trap: 'Ignore phone calls claiming pension is cancelled.' },
    ],
    NUMERACY: [
      { title: 'Counting ₹10, ₹20, ₹50, ₹100, ₹200, ₹500 Notes', callout: '₹10 • ₹20 • ₹50 • ₹100 • ₹500', rules: ['₹50 = Bright Blue | ₹100 = Lavender', '₹200 = Orange | ₹500 = Stone Grey', 'Always check bold numeral'], example: 'Two ₹100 notes + one ₹50 note = ₹250.', trap: 'Separate stuck notes carefully.' },
      { title: 'Checking Pharmacy & Grocery Bill Totals', callout: 'Add Items → Verify Total', rules: ['Check quantity of each tablet strip', 'Add prices one by one', 'Match final total'], example: 'Tablets ₹85 + Syrup ₹65 = ₹150.', trap: 'Always ask for a printed bill.' },
      { title: 'Verifying Exact Change at Medical Stores', callout: '₹500 − ₹160 = ₹340', rules: ['Count up from ₹160 to ₹500', '₹160 + ₹40 = ₹200', '₹200 + ₹300 = ₹500 → ₹340'], example: 'Pay ₹500 for ₹160 medicine → ₹340 back.', trap: 'Count change before leaving counter.' },
      { title: 'Monthly Pension & Medical Expense Planning', callout: 'Pension − Medicines = Balance', rules: ['Set aside monthly medicine money first', 'Keep household share separate', 'Save small buffer'], example: '₹4,000 pension − ₹900 medicines = ₹3,100 left.', trap: 'Buy generic/Jan Aushadhi medicines when prescribed to save.' },
      { title: 'Fixed Deposit Interest & Passbook Balance', callout: 'Principal + Interest = Total', rules: ['Senior FDs earn higher interest', 'Check quarterly interest credit', 'Verify balance'], example: '₹50,000 FD at 7.5% earns ₹3,750/year.', trap: 'Do not break FD early unless urgent.' },
      { title: 'Checking Milk, Newspaper & Helper Tallies', callout: 'Days × Daily Rate = Monthly', rules: ['Mark calendar days received', 'Count total days', 'Multiply by daily price'], example: '28 days × ₹30 milk = ₹840.', trap: 'Mark absent days on your wall calendar.' },
      { title: 'Comparing Medicine Strip Unit Prices', callout: '10 Tabs ₹100 = ₹10/Tab', rules: ['Divide strip price by tablet count', 'Compare brands with same salt', 'Ask doctor/pharmacist'], example: '10 tablets for ₹50 = ₹5 per tablet.', trap: 'Check if price is per strip or per tablet.' },
      { title: 'Spotting Overcharging on Bills', callout: 'MRP = Maximum Price', rules: ['No one can charge above MRP', 'Check weighing scale zero', 'Verify date'], example: 'If MRP is ₹45, never pay ₹50.', trap: 'Question any extra "service" charge on groceries.' },
    ],
    DIGITAL_PHONE: [
      { title: 'One-Tap Calls & Voice Notes to Family', callout: '📞 Tap Photo • 🎤 Hold to Speak', rules: ['Save family with large photo icons', 'Tap green phone to call', 'Hold mic for voice note'], example: 'Send a 5-second voice greeting to grandchildren.', trap: 'Wait for dial tone before speaking.' },
      { title: 'Calling Emergency Services (108, 112, 1930)', callout: '108 Ambulance • 112 Emergency', rules: ['108 = Free Medical Ambulance', '112 = Police / Fire', '1930 = Cyber Scam Helpline'], example: 'State your name and village landmark clearly.', trap: 'Keep phone charged above 20%.' },
      { title: 'Spotting Fake "Pension Blocked / KYC" Scam Calls', callout: '🚫 NEVER SHARE OTP OR PIN', rules: ['Pension office never asks OTP on call', 'Hang up on threats', 'Visit bank branch in person'], example: 'Caller says "Send OTP to unblock pension" → SCAM!', trap: 'Never press links sent by unknown numbers.' },
      { title: 'Checking Incoming Pension Credit SMS Safely', callout: 'Credited = Money Arrived', rules: ['Look for "Credited" in bank SMS', 'Check last 4 digits of A/C', 'Ignore lottery SMS'], example: 'SMS: "Rs.3,000 Credited to A/C **18."', trap: 'Delete messages promising free gifts.' },
      { title: 'Adjusting Font Size & Brightness', callout: 'Settings → Display → Large Text', rules: ['Increase font size to Large', 'Turn up brightness outdoors', 'Enable loud ringtone'], example: 'Large text makes reading SMS effortless.', trap: 'Ask family once to set Large Text.' },
      { title: 'Blocking Spam Callers', callout: 'Tap Info (i) → Block Number', rules: ['Do not answer unknown +92/+44 calls', 'Tap Block & Report Spam', 'Silence unknown callers'], example: 'Block repeated telemarketers in 2 taps.', trap: 'Never call back missed international calls.' },
      { title: 'Safe QR/UPI With Family Verification', callout: 'Check Name • Hear Soundbox', rules: ['Verify shop name on screen', 'Never enter PIN to receive', 'Ask family if unsure'], example: 'Wait for shop soundbox to announce payment.', trap: 'Never share your 4/6-digit UPI PIN.' },
      { title: 'Keeping Medical Prescriptions on Phone', callout: 'Photo Folder: "My Health"', rules: ['Take clear photo of every prescription', 'Save in "My Health" album', 'Show doctor easily'], example: 'Even if paper is lost, your phone has the record.', trap: 'Keep screen lock ON for privacy.' },
    ],
  },
};

function buildChapter(subjectCode, idx, item) {
  const seq = idx + 1;
  const level = seq <= 3 ? 'LEVEL_1' : seq <= 6 ? 'LEVEL_2' : 'LEVEL_3';
  const slides = [
    { label: 'Slide 1 of 4 • Real-Life Concept', heading: item.title, callout: item.callout, body: `Why this matters: ${item.title} helps you handle daily tasks independently.` },
    { label: 'Slide 2 of 4 • Step-by-Step Rules', heading: '3 Key Rules to Remember', callout: item.rules[0], body: item.rules.join('  •  ') },
    { label: 'Slide 3 of 4 • Worked Example', heading: 'Real-World Example', callout: 'Practice Case', body: item.example },
    { label: 'Slide 4 of 4 • Watch Out!', heading: 'Common Mistake to Avoid', callout: 'Safety Tip', body: item.trap },
  ];

  const quizQuestions = [
    {
      id: `${subjectCode}_C${seq}_Q1`,
      question_text: `1. In "${item.title}", what is the key rule: "${item.rules[0].split('=')[0].trim()}"?`,
      options: {
        A: { text: item.rules[0], is_correct: true, voice_feedback: `Spot on! ${item.rules[0]}.` },
        B: { text: 'Ignore it completely', is_correct: false, voice_feedback: `Not quite—remember: ${item.rules[0]}.` },
        C: { text: 'Only for office staff', is_correct: false, voice_feedback: `This is for everyone: ${item.rules[0]}.` },
        D: { text: 'None of the above', is_correct: false, voice_feedback: `The right rule is: ${item.rules[0]}.` },
      },
    },
    {
      id: `${subjectCode}_C${seq}_Q2`,
      question_text: `2. Which practical rule from "${item.title}" is correct?`,
      options: {
        A: { text: 'Guess without checking', is_correct: false, voice_feedback: `Always follow: ${item.rules[1]}.` },
        B: { text: item.rules[1], is_correct: true, voice_feedback: `Well done! ${item.rules[1]} is right.` },
        C: { text: 'Ask a stranger to decide', is_correct: false, voice_feedback: `You can do it yourself: ${item.rules[1]}.` },
        D: { text: 'Pay extra without asking', is_correct: false, voice_feedback: `Remember: ${item.rules[1]}.` },
      },
    },
    {
      id: `${subjectCode}_C${seq}_Q3`,
      question_text: `3. Real-world check: ${item.example.slice(0, 75)} What should you do?`,
      options: {
        A: { text: 'Walk away without checking', is_correct: false, voice_feedback: `Check carefully: ${item.example}` },
        B: { text: 'Throw away the receipt', is_correct: false, voice_feedback: `Keep details safe! ${item.example}` },
        C: { text: `Verify "${item.callout.split('•')[0].trim()}" carefully`, is_correct: true, voice_feedback: `Excellent! Checking ${item.callout.split('•')[0].trim()} keeps you safe.` },
        D: { text: 'Share your private PIN', is_correct: false, voice_feedback: `Never share PINs! Check ${item.callout.split('•')[0].trim()}.` },
      },
    },
    {
      id: `${subjectCode}_C${seq}_Q4`,
      question_text: `4. Safety Trap: What mistake should you AVOID in "${item.title}"?`,
      options: {
        A: { text: item.trap, is_correct: true, voice_feedback: `Great catch! ${item.trap}` },
        B: { text: 'Reading slowly and carefully', is_correct: false, voice_feedback: `Reading carefully is good! Avoid: ${item.trap}` },
        C: { text: 'Checking numbers twice', is_correct: false, voice_feedback: `Double-checking is smart! Avoid: ${item.trap}` },
        D: { text: 'Practicing with your mascot', is_correct: false, voice_feedback: `Watch out for: ${item.trap}` },
      },
    },
    {
      id: `${subjectCode}_C${seq}_Q5`,
      question_text: `5. Final Check: How do you apply "${item.rules[2]}" in daily life?`,
      options: {
        A: { text: 'Only on holidays', is_correct: false, voice_feedback: `Use it every day: ${item.rules[2]}.` },
        B: { text: 'Never use it outside home', is_correct: false, voice_feedback: `Remember: ${item.rules[2]}.` },
        C: { text: 'Wait for someone else', is_correct: false, voice_feedback: `You are independent now! ${item.rules[2]}.` },
        D: { text: item.rules[2], is_correct: true, voice_feedback: `Fantastic! You mastered ${item.title}!` },
      },
    },
  ];

  return {
    lesson_id: `${subjectCode}_LESSON_${seq}`,
    sequence: seq,
    level,
    title: item.title,
    real_world_scenario: item.example,
    slides,
    recap_takeaway: `${item.title}: ${item.rules[0]} | ${item.trap}`,
    quiz_questions: quizQuestions,
  };
}

export function getCurriculumForLearner(ageGroup = '36-55', chosenSubjects = ['READING_WRITING', 'NUMERACY', 'DIGITAL_PHONE']) {
  const cohortKey = AGE_CURRICULA[ageGroup] ? ageGroup : '36-55';
  const cohortData = AGE_CURRICULA[cohortKey];
  const subjects = Array.isArray(chosenSubjects) && chosenSubjects.length > 0
    ? chosenSubjects.filter((s) => cohortData[s])
    : Object.keys(cohortData);

  const result = {};
  for (const subj of subjects.length > 0 ? subjects : Object.keys(cohortData)) {
    result[subj] = cohortData[subj].map((item, idx) => buildChapter(subj, idx, item));
  }
  return result;
}

export const SYLLABUS = getCurriculumForLearner('36-55', ['READING_WRITING', 'NUMERACY', 'DIGITAL_PHONE']);

export default SYLLABUS;
