// Template-based "AI" content generation for the demo. Deterministic and instant,
// wrapped in a short simulated delay by the caller.
import { Platform } from './models';

export interface Brief {
  goal: string;
  audience: string;
  tone: string;
  platform: Platform;
  language: 'en' | 'hi';
  topic: string;
}
export interface Variant { id: string; angle: string; template: number; body: string; hashtags: string[]; imagePrompt: string; language: 'en' | 'hi' }

const AUDIENCE_HI: Record<string, string> = {
  'Plant & maintenance heads': 'प्लांट और मेंटेनेंस प्रमुख',
  'Procurement teams': 'खरीद टीमें',
  'Dealers & distributors': 'डीलर और वितरक',
  'Farmers & contractors': 'किसान और ठेकेदार',
};
const CTA: Record<string, string> = {
  'Generate leads': 'Book a free plant assessment →',
  'Promote an offer': 'Claim the offer before 31 Dec →',
  'Build awareness': 'Follow us for more practical engineering tips.',
  'Educate': 'Save this post and share it with your maintenance team.',
  'Promote an event': 'Register free – limited seats →',
};
const CTA_HI: Record<string, string> = {
  'Generate leads': 'मुफ़्त प्लांट जाँच बुक करें →',
  'Promote an offer': '31 दिसंबर से पहले ऑफ़र का लाभ उठाएँ →',
  'Build awareness': 'ऐसी और जानकारी के लिए हमें फ़ॉलो करें।',
  'Educate': 'यह पोस्ट सेव करें और अपनी टीम के साथ शेयर करें।',
  'Promote an event': 'मुफ़्त रजिस्टर करें – सीटें सीमित हैं →',
};
const OPENER: Record<string, string> = {
  Professional: '',
  Friendly: '👋 ',
  Bold: '⚡ ',
  Educational: '💡 ',
};

function hashtags(platform: Platform, topic: string, lang: 'en' | 'hi'): string[] {
  const t = topic.toLowerCase();
  const base = lang === 'hi' ? ['#AutrixDemo', '#बिजलीबचत', '#मेकइनइंडिया'] : ['#AutrixDemo', '#Manufacturing', '#MakeInIndia'];
  if (t.includes('ie3') || t.includes('motor') || t.includes('energy')) base.push(lang === 'hi' ? '#IE3मोटर' : '#EnergyEfficiency');
  if (t.includes('solar')) base.push(lang === 'hi' ? '#सोलरपंप' : '#SolarPumps');
  if (t.includes('pump')) base.push('#Pumps');
  if (platform === 'linkedin') base.push('#B2B');
  if (platform === 'instagram') base.push('#IndustrialDesign');
  return platform === 'x' ? base.slice(0, 3) : base.slice(0, 6);
}

export function generateVariants(b: Brief): Variant[] {
  const topic = b.topic.trim() || 'IE3 motors that cut power bills by up to 18%';
  const aud = b.audience;
  const o = OPENER[b.tone] ?? '';
  const short = b.platform === 'x';
  if (b.language === 'hi') {
    const audHi = AUDIENCE_HI[aud] ?? aud;
    const cta = CTA_HI[b.goal] ?? CTA_HI['Generate leads'];
    return [
      { id: 'v1', angle: 'समस्या → समाधान', template: 0, language: 'hi', body: `${o}क्या आपका प्लांट अब भी ज़रूरत से ज़्यादा बिजली ख़र्च कर रहा है? ${topic} — 600+ भारतीय प्लांट पहले ही बचत कर रहे हैं।${short ? '' : ' हमारे इंजीनियर 48 घंटे में आपके प्लांट की मुफ़्त जाँच करेंगे।'} ${cta}`, hashtags: hashtags(b.platform, topic, 'hi'), imagePrompt: 'Plant manager smiling at a falling electricity bill graph, factory floor, indigo and teal accents' },
      { id: 'v2', angle: 'ग्राहक की कहानी', template: 1, language: 'hi', body: `${o}पुणे की एक डेयरी ने ${topic.toLowerCase()} अपनाकर 40% कम डाउनटाइम और हर साल ₹9.6 लाख की बचत की।${short ? '' : ' अब बारी आपकी है — '}${audHi} के लिए ख़ास सलाह। ${cta}`, hashtags: hashtags(b.platform, topic, 'hi'), imagePrompt: 'Clean dairy processing plant with modern pumps, workers in white uniforms, warm natural light' },
      { id: 'v3', angle: '3 कारण', template: 2, language: 'hi', body: `${o}${audHi} क्यों बदल रहे हैं:\n✅ बिजली बिल में 18% तक कमी\n✅ 24×7 सर्विस सपोर्ट\n✅ 11 महीने में पूरा रिटर्न\n${cta}`, hashtags: hashtags(b.platform, topic, 'hi'), imagePrompt: 'Three-panel infographic: lightning bolt, service engineer, rupee coin — flat illustration, brand colours' },
    ];
  }
  const cta = CTA[b.goal] ?? CTA['Generate leads'];
  return [
    { id: 'v1', angle: 'Problem → solution', template: 0, language: 'en', body: `${o}Is your plant still paying for power it wastes? ${topic} — and 600+ Indian plants are already saving.${short ? '' : ' Our engineers will audit your pumps and motors in 48 hours and show you the payback, line by line.'} ${cta}`, hashtags: hashtags(b.platform, topic, 'en'), imagePrompt: 'Plant manager smiling at a falling electricity bill graph on a tablet, factory floor, indigo and teal accents' },
    { id: 'v2', angle: 'Customer story', template: 1, language: 'en', body: `${o}A Pune dairy cut downtime by 40% and saves ₹9.6L a year after switching to ${topic.charAt(0).toLowerCase() + topic.slice(1)}.${short ? '' : ` Here is what ${aud.toLowerCase()} can learn from their 90-day rollout.`} ${cta}`, hashtags: hashtags(b.platform, topic, 'en'), imagePrompt: 'Clean dairy processing plant with modern pumps, workers in white uniforms, warm natural light' },
    { id: 'v3', angle: '3 reasons', template: 2, language: 'en', body: `${o}3 reasons ${aud.toLowerCase()} are switching:\n✅ Up to 18% lower power bills\n✅ 24×7 service from 40+ locations\n✅ Payback in about 11 months\n${cta}`, hashtags: hashtags(b.platform, topic, 'en'), imagePrompt: 'Three-panel infographic: lightning bolt, service engineer, rupee coin — flat illustration, brand colours' },
  ];
}

export type Improve = 'shorter' | 'formal' | 'cta' | 'hindi';

export function improve(v: Variant, action: Improve, brief: Brief): Variant {
  switch (action) {
    case 'shorter': {
      const lines = v.body.split('\n');
      if (lines.length > 2) return { ...v, body: [lines[0], lines[1], lines[lines.length - 1]].join('\n') };
      const sentences = v.body.match(/[^.!?।]+[.!?।]+|\S[^.!?।]*$/g) ?? [v.body];
      return { ...v, body: sentences.length > 2 ? [sentences[0], sentences[sentences.length - 1]].join(' ').replace(/\s+/g, ' ').trim() : v.body };
    }
    case 'formal':
      return {
        ...v,
        body: v.body
          .replace(/^[👋⚡💡]\s*/u, '')
          .replace(/✅ /g, '• ')
          .replace(/ →/g, '.')
          .replace(/Is your plant still paying for power it wastes\?/, 'Many plants continue to pay for energy that is lost in inefficient equipment.')
          .replace(/are switching/, 'are choosing to upgrade')
          .replace(/Book a free plant assessment\./, 'We would be pleased to arrange a complimentary plant assessment.'),
      };
    case 'cta': {
      const extra = v.language === 'hi' ? '📞 WhatsApp करें: +91 55500 01234' : brief.platform === 'linkedin' ? '📩 Comment “AUDIT” and our team will reach out today.' : '📞 WhatsApp us on +91 55500 01234 for a same-day callback.';
      return v.body.includes(extra) ? v : { ...v, body: `${v.body}\n${extra}` };
    }
    case 'hindi': {
      if (v.language === 'hi') return v;
      const hi = generateVariants({ ...brief, language: 'hi' })[v.template];
      return { ...hi, id: v.id };
    }
  }
}
