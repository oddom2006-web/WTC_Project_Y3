// src/app/pricing/content.ts — texts for the public pricing page (en / km / ch)
import type { Lang } from '@/context/LanguageContext';

export interface PricingText {
  back: string; title: string; subtitle: string;
  formulaTitle: string; formula: string; formulaNote: string;
  partBaseTitle: string; partBaseDesc: string;
  partWeightTitle: string; partWeightDesc: string;
  partDistTitle: string; partDistDesc: string;
  servicesTitle: string;
  directName: string; directTag: string; directDesc: string; directPoints: string[];
  consName: string; consTag: string; consDesc: string; consPoints: string[];
  rateBase: string; ratePerKg: string; ratePerKm: string; rateMin: string;
  whyTitle: string; whyText: string;
  calcTitle: string; calcDesc: string; weightLabel: string; distanceLabel: string; serviceLabel: string;
  resultTitle: string; rowBase: string; rowWeight: string; rowDistance: string; rowMin: string; rowTotal: string;
  saveText: string; // contains {amount}
  tableTitle: string; tableDesc: string; colWeight: string;
  notesTitle: string; notes: string[];
  ctaTitle: string; ctaBook: string; ctaTrack: string;
}

export const PRICING_TEXT: Record<Lang, PricingText> = {
  en: {
    back: 'Back to Homepage',
    title: 'Delivery Pricing',
    subtitle: "Simple, transparent rates. Your price depends on the parcel's weight, the distance between branches, and the service you choose.",
    formulaTitle: 'How we calculate your price',
    formula: 'Price = Base fee + (Weight × Rate per kg) + (Distance × Rate per km)',
    formulaNote: 'If the total is below the minimum price, we charge the minimum price. Distance is the straight-line distance between the sender branch and the receiver branch.',
    partBaseTitle: 'Base fee', partBaseDesc: 'A fixed starting fee for every order.',
    partWeightTitle: 'Weight', partWeightDesc: 'Heavier parcels cost more to carry.',
    partDistTitle: 'Distance', partDistDesc: 'Longer routes use more fuel and driver time.',
    servicesTitle: 'Choose your delivery type',
    directName: 'Direct Delivery (Door-to-Door)', directTag: 'Faster · Higher price',
    directDesc: 'One driver picks up from the sender and delivers straight to the receiver. The whole trip is for your parcel only.',
    directPoints: ['Pickup from the sender', 'Delivered straight to the receiver', 'No waiting for other parcels', 'Best for urgent or valuable items'],
    consName: 'Branch Drop-off (Branch-to-Branch)', consTag: 'Cheaper · Shared trip',
    consDesc: "You bring the parcel to a branch. We batch it with other customers' parcels going the same way, so the cost of the trip is shared.",
    consPoints: ['Drop your parcel at the sender branch', 'Grouped with other parcels on the same route', 'Receiver collects it at the receiver branch', 'Best for everyday, non-urgent parcels'],
    rateBase: 'Base fee', ratePerKg: 'Per kg', ratePerKm: 'Per km', rateMin: 'Minimum price',
    whyTitle: 'Why is Direct Delivery more expensive?',
    whyText: "With direct delivery a driver makes a dedicated trip for one customer, so one customer pays for the whole trip. With branch drop-off, many customers' parcels travel together on one run, so each customer pays only a share of it.",
    calcTitle: 'Price calculator', calcDesc: 'Try your own weight and distance to see how the price is built up.',
    weightLabel: 'Weight (kg)', distanceLabel: 'Distance between branches (km)', serviceLabel: 'Delivery type',
    resultTitle: 'Price breakdown', rowBase: 'Base fee', rowWeight: 'Weight', rowDistance: 'Distance',
    rowMin: 'Minimum price applied', rowTotal: 'Total',
    saveText: 'Branch drop-off saves you {amount} compared with direct delivery.',
    tableTitle: 'Example prices', tableDesc: 'Estimated prices for common weights and distances.', colWeight: 'Weight',
    notesTitle: 'Good to know',
    notes: [
      'All prices are in US dollars (USD).',
      'The exact price is shown before you submit your order.',
      "If a distance can't be measured, the price uses the base fee and weight only.",
      'Payment: cash on delivery, QR (bank / Bakong app), or card arranged with our team.',
    ],
    ctaTitle: 'Ready to send a parcel?', ctaBook: 'Book a Delivery', ctaTrack: 'Track a Package',
  },
  km: {
    back: 'ត្រឡប់ទៅទំព័រដើម',
    title: 'តម្លៃសេវាដឹកជញ្ជូន',
    subtitle: 'តម្លៃច្បាស់លាស់ និងងាយយល់។ តម្លៃរបស់អ្នកអាស្រ័យលើទម្ងន់កញ្ចប់ ចម្ងាយរវាងសាខា និងប្រភេទសេវាដែលអ្នកជ្រើសរើស។',
    formulaTitle: 'របៀបដែលយើងគិតតម្លៃ',
    formula: 'តម្លៃ = ថ្លៃមូលដ្ឋាន + (ទម្ងន់ × តម្លៃក្នុង ១ គីឡូ) + (ចម្ងាយ × តម្លៃក្នុង ១ គីឡូម៉ែត្រ)',
    formulaNote: 'បើតម្លៃសរុបទាបជាងតម្លៃអប្បបរមា យើងគិតតាមតម្លៃអប្បបរមា។ ចម្ងាយគឺជាចម្ងាយបន្ទាត់ត្រង់រវាងសាខាអ្នកផ្ញើ និងសាខាអ្នកទទួល។',
    partBaseTitle: 'ថ្លៃមូលដ្ឋាន', partBaseDesc: 'ថ្លៃចាប់ផ្តើមថេរសម្រាប់រាល់ការបញ្ជាទិញ។',
    partWeightTitle: 'ទម្ងន់', partWeightDesc: 'កញ្ចប់ដែលធ្ងន់ជាងត្រូវចំណាយច្រើនជាងក្នុងការដឹក។',
    partDistTitle: 'ចម្ងាយ', partDistDesc: 'ផ្លូវដែលឆ្ងាយជាងប្រើប្រេង និងពេលវេលាអ្នកបើកបរច្រើនជាង។',
    servicesTitle: 'ជ្រើសរើសប្រភេទដឹកជញ្ជូន',
    directName: 'ដឹកជញ្ជូនផ្ទាល់ (ដល់ផ្ទះ)', directTag: 'លឿនជាង · តម្លៃខ្ពស់ជាង',
    directDesc: 'អ្នកបើកបរម្នាក់មកយកពីអ្នកផ្ញើ ហើយដឹកដល់អ្នកទទួលដោយផ្ទាល់។ ដំណើរទាំងមូលសម្រាប់កញ្ចប់របស់អ្នកតែម្នាក់។',
    directPoints: ['មកយកពីអ្នកផ្ញើ', 'ដឹកដល់អ្នកទទួលដោយផ្ទាល់', 'មិនចាំបាច់រង់ចាំកញ្ចប់ផ្សេង', 'ល្អបំផុតសម្រាប់ឥវ៉ាន់បន្ទាន់ ឬមានតម្លៃ'],
    consName: 'ដាក់ត្រង់សាខា (សាខាទៅសាខា)', consTag: 'ថោកជាង · ចែករំលែកដំណើរ',
    consDesc: 'អ្នកយកកញ្ចប់មកដាក់ត្រង់សាខា។ យើងដឹកវារួមជាមួយកញ្ចប់របស់អតិថិជនផ្សេងទៀតដែលទៅទិសដៅដូចគ្នា ដូច្នេះថ្លៃដំណើរត្រូវបានចែករំលែក។',
    consPoints: ['យកកញ្ចប់មកដាក់ត្រង់សាខាអ្នកផ្ញើ', 'ដឹករួមជាមួយកញ្ចប់ផ្សេងទៀតលើផ្លូវដូចគ្នា', 'អ្នកទទួលមកយកត្រង់សាខាអ្នកទទួល', 'ល្អបំផុតសម្រាប់កញ្ចប់ធម្មតា មិនបន្ទាន់'],
    rateBase: 'ថ្លៃមូលដ្ឋាន', ratePerKg: 'ក្នុង ១ គីឡូ', ratePerKm: 'ក្នុង ១ គីឡូម៉ែត្រ', rateMin: 'តម្លៃអប្បបរមា',
    whyTitle: 'ហេតុអ្វីដឹកជញ្ជូនផ្ទាល់ថ្លៃជាង?',
    whyText: 'ការដឹកជញ្ជូនផ្ទាល់ អ្នកបើកបរធ្វើដំណើរពិសេសសម្រាប់អតិថិជនម្នាក់ ដូច្នេះអតិថិជនម្នាក់ទូទាត់ថ្លៃដំណើរទាំងមូល។ ចំណែកការដាក់ត្រង់សាខា កញ្ចប់របស់អតិថិជនច្រើននាក់ធ្វើដំណើរជាមួយគ្នាក្នុងដំណើរតែមួយ ដូច្នេះអតិថិជននីមួយៗបង់តែចំណែកមួយប៉ុណ្ណោះ។',
    calcTitle: 'ម៉ាស៊ីនគណនាតម្លៃ', calcDesc: 'សាកល្បងដាក់ទម្ងន់ និងចម្ងាយរបស់អ្នក ដើម្បីមើលថាតម្លៃត្រូវបានបង្កើតឡើងយ៉ាងដូចម្តេច។',
    weightLabel: 'ទម្ងន់ (គីឡូ)', distanceLabel: 'ចម្ងាយរវាងសាខា (គីឡូម៉ែត្រ)', serviceLabel: 'ប្រភេទដឹកជញ្ជូន',
    resultTitle: 'ការបែងចែកតម្លៃ', rowBase: 'ថ្លៃមូលដ្ឋាន', rowWeight: 'ទម្ងន់', rowDistance: 'ចម្ងាយ',
    rowMin: 'ប្រើតម្លៃអប្បបរមា', rowTotal: 'សរុប',
    saveText: 'ការដាក់ត្រង់សាខាជួយសន្សំបាន {amount} បើធៀបនឹងការដឹកជញ្ជូនផ្ទាល់។',
    tableTitle: 'តម្លៃឧទាហរណ៍', tableDesc: 'តម្លៃប៉ាន់ស្មានសម្រាប់ទម្ងន់ និងចម្ងាយទូទៅ។', colWeight: 'ទម្ងន់',
    notesTitle: 'ចំណុចដែលគួរដឹង',
    notes: [
      'តម្លៃទាំងអស់ជាដុល្លារអាមេរិក (USD)។',
      'តម្លៃច្បាស់លាស់នឹងបង្ហាញមុនពេលអ្នកដាក់ការបញ្ជាទិញ។',
      'បើមិនអាចវាស់ចម្ងាយបាន តម្លៃនឹងគិតតែថ្លៃមូលដ្ឋាន និងទម្ងន់។',
      'ការទូទាត់៖ បង់ប្រាក់ពេលទទួល, QR (ធនាគារ / Bakong) ឬកាតដែលរៀបចំជាមួយក្រុមការងារយើង។',
    ],
    ctaTitle: 'ត្រៀមផ្ញើកញ្ចប់ហើយឬនៅ?', ctaBook: 'កក់ការដឹកជញ្ជូន', ctaTrack: 'តាមដានកញ្ចប់',
  },
  ch: {
    back: '返回首页',
    title: '配送价格',
    subtitle: '价格简单透明。费用取决于包裹重量、分支机构之间的距离以及您选择的服务。',
    formulaTitle: '价格如何计算',
    formula: '价格 = 基础费 + （重量 × 每公斤费率） + （距离 × 每公里费率）',
    formulaNote: '如果总价低于最低价格，则按最低价格收费。距离是寄件网点与收件网点之间的直线距离。',
    partBaseTitle: '基础费', partBaseDesc: '每个订单的固定起步费。',
    partWeightTitle: '重量', partWeightDesc: '包裹越重，运输成本越高。',
    partDistTitle: '距离', partDistDesc: '路线越远，消耗的燃油和司机时间越多。',
    servicesTitle: '选择配送方式',
    directName: '直送（送货上门）', directTag: '更快 · 价格较高',
    directDesc: '由一名司机从寄件人处取件，并直接送到收件人手中。整趟行程只为您的包裹服务。',
    directPoints: ['上门取件', '直接送达收件人', '无需等待其他包裹', '最适合紧急或贵重物品'],
    consName: '网点寄送（网点到网点）', consTag: '更便宜 · 共享行程',
    consDesc: '您将包裹送到网点。我们会把它与同方向的其他客户包裹合并运输，因此行程成本由大家分摊。',
    consPoints: ['将包裹送到寄件网点', '与同一路线的其他包裹合并', '收件人到收件网点自取', '最适合日常、不紧急的包裹'],
    rateBase: '基础费', ratePerKg: '每公斤', ratePerKm: '每公里', rateMin: '最低价格',
    whyTitle: '为什么直送更贵？',
    whyText: '直送时，司机为一位客户专门跑一趟，因此由一位客户承担整趟行程的费用。网点寄送则是多位客户的包裹一起运输，每位客户只需承担其中一部分。',
    calcTitle: '价格计算器', calcDesc: '输入您的重量和距离，查看价格是如何构成的。',
    weightLabel: '重量（公斤）', distanceLabel: '网点之间的距离（公里）', serviceLabel: '配送方式',
    resultTitle: '价格明细', rowBase: '基础费', rowWeight: '重量', rowDistance: '距离',
    rowMin: '已按最低价格计算', rowTotal: '合计',
    saveText: '与直送相比，网点寄送可为您节省 {amount}。',
    tableTitle: '示例价格', tableDesc: '常见重量和距离的预估价格。', colWeight: '重量',
    notesTitle: '温馨提示',
    notes: [
      '所有价格均以美元（USD）计算。',
      '提交订单前会显示确切价格。',
      '如果无法测量距离，价格仅按基础费和重量计算。',
      '付款方式：货到付款、二维码（银行 / Bakong）或与我们团队安排的刷卡。',
    ],
    ctaTitle: '准备好寄包裹了吗？', ctaBook: '预约配送', ctaTrack: '追踪包裹',
  },
};