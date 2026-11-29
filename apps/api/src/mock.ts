import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { safetyWarning } from '@wanwu/shared';

const app = new Hono();
app.post('/v1/chat/completions', async (c) => {
  const body = await c.req.json();
  const identify = Array.isArray(body.messages[1].content);
  const result = identify ? {
    status: 'matched',
    primary: {
      name: '龟背竹', scientificName: 'Monstera deliciosa', category: 'plant', categoryPath: ['植物', '观叶植物'],
      confidenceLevel: 'high', confidenceSource: 'model_self',
      evidence: ['叶片具深裂与穿孔'], confusableWith: ['春羽'],
    },
    candidates: [],
  } : {
    summary: '叶片上的天然裂口与穿孔，是它最醒目的标志。',
    namingOrigin: {
      chineseOrigin: '茎节似竹，叶片孔裂形似龟背，故名龟背竹。',
      scientificOrigin: '种加词 deliciosa 意为「美味的」；属名 Monstera 的词源尚无定论。',
      certainty: 'documented',
      sources: [
        { institution: '湖南省林业局', title: '龟背竹家庭养护小窍门', url: 'http://lyj.hunan.gov.cn/tslm_71206/lykp/syjs/201512/t20151227_2609342.html', claim: '中文名：茎节似竹，叶片孔裂形似龟背。', checkedAt: null, uncertainty: '常见释义，非最早命名史。' },
        { institution: 'University of Oxford', title: 'Plants 400 — Monstera deliciosa', url: 'https://herbaria.plants.ox.ac.uk/bol/plants400/Profiles/MN/Monstera', claim: '种加词 deliciosa 意为「美味的」。', checkedAt: null, uncertainty: null },
      ],
    },
    traits: [{ label: '叶形', value: '大型心形叶，成熟时多见深裂。' }, { label: '观察', value: '资料显示节间常长出气生根。' }],
    extraNote: null,
    safetyNotice: safetyWarning,
  };
  return c.json({ choices: [{ message: { content: JSON.stringify(result) } }] });
});
serve({ fetch: app.fetch, hostname: '127.0.0.1', port: 3081 }, () => console.log('Mock OpenAI upstream: 3081'));
