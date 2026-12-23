import type { Lang } from "./index";

/** Texts of pages rendered on the server: home, catalog, product and the frame of the policy pages. */
const th = {
  home: {
    facts: [
      { title: "กระทรวงสาธารณสุขรับรอง", body: "มาตรฐานการผลิตอาหาร ระดับดีมาก" },
      { title: "วัตถุดิบสดใหม่จากฟาร์ม", body: "คัดสรรจากฟาร์มคุณภาพ ผลิตสดใหม่ทุกวัน" },
      { title: "เครื่องจักรทันสมัย", body: "สถานที่ผลิตสะอาด ถูกสุขลักษณะ ปลอดสารปนเปื้อน" },
    ],
    steps: [
      { title: "เลือกสินค้าและวิธีจัดส่ง", body: "รับที่ร้าน ฝากขนส่ง รถไฟ หรือพัสดุส่งถึงที่" },
      { title: "จ่ายผ่าน PromptPay", body: "สแกน QR จากแอปธนาคาร แล้วแนบสลิป" },
      { title: "รับของตามวันที่นัด", body: "ติดตามสถานะได้ในหน้าคำสั่งซื้อ" },
    ],
    branches: [
      {
        name: "สาขาถนนศรีณรงค์", addr: "173 ถ.ศรีณรงค์ ต.ในเมือง อ.เมือง จ.อุบลราชธานี 34000 (หน้าที่ว่าการอำเภอเมืองอุบลฯ)",
        hours: "เปิดทุกวัน 04:00 – 20:00 น.", note: "ตั้งอยู่ใจกลางเมือง สะดวกต่อการเข้าถึง",
      },
      {
        name: "สาขาถนนแจ้งสนิท", addr: "42 หมู่ที่ 9 ถ.แจ้งสนิท ต.แจระแม อ.เมือง จ.อุบลราชธานี 34000 (เยื้องศาลากลางจังหวัดประมาณ 2 กม.)",
        hours: "เปิดทุกวัน 07:00 – 19:30 น.",
        note: "อยู่นอกตัวเมือง การจราจรไม่หนาแน่น มีที่จอดรถกว้างขวาง รองรับรถบัสและรถส่วนตัวได้หลายคัน ภายในบริเวณมีร้านกาแฟ HAi COFFEE เปิด 08:00 – 19:00 น.",
      },
      {
        name: "สาขาบุ่งหวาย", addr: "251 หมู่ที่ 19 ต.บุ่งหวาย อ.วารินชำราบ จ.อุบลราชธานี 34310 (เจ้าเก่า · ติดทางหลวงแผ่นดิน 226)",
        hours: "เปิดทุกวัน 06:00 – 19:00 น.", note: "มีคาเฟ่ อาหารและเครื่องดื่ม และโซนของเล่นเด็ก ห้องน้ำสะอาด",
      },
    ],
    bandName: { yellow: "ยางเหลือง", red: "ยางแดง", green: "ยางเขียว" } as Record<string, string>,
    preview: "โหมดตัวอย่าง: ลูกค้ายังไม่เห็นแคมเปญนี้", everyDay: "จัดส่งทุกวัน ยกเว้นวันอาทิตย์",
    campaignTitle: "หมูยอต้นตำรับเมืองอุบลฯ", eyebrow: "ร้านหมูยอแม่ฮาย · อุบลราชธานี",
    h1: ["หมูยอต้นตำรับ", "เมืองอุบลฯ", " ห่อใบตอง สดใหม่ทุกเช้า"],
    lead: "ผลิตทุกวันจากวัตถุดิบคัดสรร มัดยางสีบอกรส สั่งออนไลน์ จ่ายผ่าน PromptPay ส่งถึงบ้านหรือรับที่ร้าน",
    shop: "เลือกซื้อสินค้า", askBands: "สียางบอกรสอะไร?", certified: "รับรองโดยกระทรวงสาธารณสุข", branchCount: (n: number) => `${n} สาขาในอุบลฯ`,
    promptpay: "จ่ายผ่าน PromptPay", photoAlt: "หมูยอห่อใบตอง มัดยางสี", guide: "ดูสียาง รู้รสชาติ", gifts: "ของฝากเทศกาล",
    byType: "เลือกตามประเภท", seeAll: (n: number) => `ดูสินค้าทั้งหมด ${n} รายการ`, count: (n: number) => `${n} รายการ`,
    best: "ขายดีประจำร้าน", ours: "สินค้าของเรา", bestSub: "รสที่ลูกค้าสั่งซ้ำบ่อยที่สุด", all: "ดูทั้งหมด",
    bandTitle: "สียางบนห่อ บอกรสข้างใน",
    bandBody: "หมูยอแม่ฮายทุกแท่งห่อใบตองแบบดั้งเดิม แล้วมัดด้วยยางสีต่างกันตามรส ซื้อไปฝากใครก็บอกได้ทันทีว่าแท่งไหนรสอะไร",
    bandAll: "ดูหมูยอทุกรส", stepsTitle: "สั่งซื้อง่าย 3 ขั้นตอน", stepsSub: "ไม่ต้องสมัครสมาชิก ติดตามสถานะได้ด้วยเลขคำสั่งซื้อ",
    receive: "วิธีรับสินค้า:", ways: ["รับที่ร้าน", "ฝากรถทัวร์ / ขนส่ง", "ฝากรถไฟ", "พัสดุส่งถึงบ้าน"], factsLabel: "จุดเด่นของร้าน",
    visit: "แวะมาที่ร้าน", visitSub: (n: number) => `${n} สาขาในจังหวัดอุบลราชธานี เปิดทุกวัน`, directions: "นำทาง",
  },
  catalog: { title: "สินค้าของเรา", types: "ประเภทสินค้า", all: "ทั้งหมด", count: (n: number) => `${n} รายการ`, none: "ไม่พบสินค้าที่ตรงกับที่ค้นหา" },
  product: {
    notFound: "ไม่พบสินค้า", crumbs: "เส้นทางหน้า", bands: "ยางสีบอกรส", until: (d: string) => ` ถึง ${d}`,
    description: "รายละเอียดสินค้า", ingredients: "ส่วนผสม", storage: "การเก็บรักษา", fda: "เลข อย.",
    promise: [
      { title: "สั่งก่อน 13:00 น. รับของวันถัดไป", body: "จัดส่งทุกวัน ยกเว้นวันอาทิตย์" },
      { title: "รับที่ร้าน · ฝากขนส่ง · รถไฟ · พัสดุ", body: "ค่าจัดส่งร้านจะแจ้งหลังรับคำสั่งซื้อ" },
      { title: "กระทรวงสาธารณสุขรับรอง", body: "ผลิตสดใหม่ทุกวัน จากวัตถุดิบคัดสรร" },
    ],
    related: (category: string) => `${category}รสอื่นที่คุณอาจชอบ`,
  },
  legal: {
    tabs: "นโยบายและเงื่อนไข", toc: "หัวข้อในหน้านี้", draftBefore: "ฉบับร่าง รอเจ้าของร้านกรอกข้อมูลในช่อง", draftAfter: "และให้ที่ปรึกษากฎหมายตรวจก่อนเปิดใช้งาน",
    thaiOnly: "", updated: "ปรับปรุงล่าสุด", ask: "มีคำถามเกี่ยวกับหน้านี้?", askLine: "ถามร้านได้ทาง LINE", askPhone: "หรือโทร",
  },
};

export type Pages = typeof th;

const en: Pages = {
  home: {
    facts: [
      { title: "Certified by the Ministry of Public Health", body: "Food production standard, “very good” level" },
      { title: "Fresh ingredients from the farm", body: "Selected from quality farms, made fresh every day" },
      { title: "Modern equipment", body: "A clean, hygienic kitchen, free from contaminants" },
    ],
    steps: [
      { title: "Choose products and delivery", body: "Pickup, bus or cargo, train, or parcel to your door" },
      { title: "Pay with PromptPay", body: "Scan the QR with a Thai banking app, then attach the slip" },
      { title: "Receive it on the day you chose", body: "Follow the status on your order page" },
    ],
    branches: [
      {
        name: "Srinarong Road branch", addr: "173 Srinarong Road, Nai Mueang, Mueang, Ubon Ratchathani 34000 (in front of the Mueang Ubon district office)",
        hours: "Open daily 04:00 – 20:00", note: "In the centre of town and easy to reach",
      },
      {
        name: "Chaeng Sanit Road branch", addr: "42 Moo 9, Chaeng Sanit Road, Chaeramae, Mueang, Ubon Ratchathani 34000 (about 2 km from the provincial hall)",
        hours: "Open daily 07:00 – 19:30",
        note: "Outside town with light traffic and a large car park for coaches and cars. HAi COFFEE is on site, open 08:00 – 19:00",
      },
      {
        name: "Bung Wai branch", addr: "251 Moo 19, Bung Wai, Warin Chamrap, Ubon Ratchathani 34310 (the original shop, on Highway 226)",
        hours: "Open daily 06:00 – 19:00", note: "Café, food and drinks, a play area for children and clean toilets",
      },
    ],
    bandName: { yellow: "Yellow band", red: "Red band", green: "Green band" },
    preview: "Preview: customers cannot see this campaign yet", everyDay: "Deliveries every day except Sunday",
    campaignTitle: "The original moo yo from Ubon", eyebrow: "Mae Hai Moo Yo · Ubon Ratchathani",
    h1: ["The original moo yo ", "from Ubon", ", wrapped in banana leaf, fresh every morning"],
    lead: "Moo yo is a smooth Vietnamese-style pork sausage. We make it every day and tie each one with a coloured band that tells the flavour. Order online, pay with PromptPay, and have it delivered or pick it up.",
    shop: "Shop now", askBands: "What do the bands mean?", certified: "Certified by the Ministry of Public Health", branchCount: (n) => `${n} branches in Ubon`,
    promptpay: "Pay with PromptPay", photoAlt: "Moo yo wrapped in banana leaf with coloured bands", guide: "The band tells the flavour", gifts: "Festival gifts",
    byType: "Shop by type", seeAll: (n) => `See all ${n} products`, count: (n) => `${n} ${n === 1 ? "product" : "products"}`,
    best: "Best sellers", ours: "Our products", bestSub: "The flavours customers order again and again", all: "See all",
    bandTitle: "The band on the outside tells the flavour inside",
    bandBody: "Every Mae Hai moo yo is wrapped in banana leaf the traditional way, then tied with a band whose colour shows the flavour. Handy when you buy several as gifts.",
    bandAll: "See every moo yo flavour", stepsTitle: "Order in 3 easy steps", stepsSub: "No account needed. Follow your order with its number",
    receive: "Ways to receive it:", ways: ["Pickup at a branch", "Bus / cargo", "Train", "Parcel to your door"], factsLabel: "Why our shop",
    visit: "Visit us", visitSub: (n) => `${n} branches in Ubon Ratchathani, open every day`, directions: "Directions",
  },
  catalog: { title: "Our products", types: "Product types", all: "All", count: (n) => `${n} ${n === 1 ? "product" : "products"}`, none: "No products match your search" },
  product: {
    notFound: "Product not found", crumbs: "Breadcrumb", bands: "The band colour tells the flavour", until: (d) => ` until ${d}`,
    description: "Description", ingredients: "Ingredients", storage: "Storage", fda: "Thai FDA number",
    promise: [
      { title: "Order before 13:00 to receive it the next day", body: "Deliveries every day except Sunday" },
      { title: "Pickup · bus or cargo · train · parcel", body: "The shop confirms the delivery fee after receiving your order" },
      { title: "Certified by the Ministry of Public Health", body: "Made fresh every day with selected ingredients" },
    ],
    related: (category) => `You may also like: ${category}`,
  },
  legal: {
    tabs: "Policies and terms", toc: "On this page", draftBefore: "Draft. The shop owner still has to complete the fields marked", draftAfter: "and have it checked by a legal adviser before it is used.",
    thaiOnly: "This document is in Thai for now, and the Thai text is the one that applies. Ask us on LINE @maehai or call 081-878-5474 if you need help with it.",
    updated: "Last updated", ask: "Questions about this page?", askLine: "Ask us on LINE", askPhone: "or call",
  },
};

const ALL: Record<Lang, Pages> = { th, en };
export const pages = (lang: Lang): Pages => ALL[lang];
