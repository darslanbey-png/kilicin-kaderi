// Ana hikâye adımı dışında NPC'lerle yapılan konuşmalar. Oyuncu özelliklerini sayı olarak göremez;
// ama insanların ona nasıl davrandığından kim olduğunu anlar.
import { bond, add, addBond } from './content.js';
import { repTitle } from '../../shared/constants.js';

const pick = (arr, c) => arr[(c.id + Math.floor(Date.now() / 60000)) % arr.length];
const close = { id: 'close', text: 'Ayrıl.' };

export const AMBIENT = {
  takeshi(c) {
    const t = c.traits, f = c.flags;
    let text;
    if (f.takeshi === 'enemy') text = 'Takeshi seninle konuşmuyor. Yalnızca kılıcını bileyliyor; her darbede biraz daha yaşlanmış görünüyor.';
    else if (f.takeshi === 'forgiven') text = '"Bugün kılıcın daha sakin, {name}. Sakin kılıç, uzun yaşar."';
    else if (f.takeshi === 'left') text = 'Takeshi seni görünce bir an duraksıyor. "Aiko seni soruyor," diyor yalnızca.';
    else if (t.discipline >= 6) text = '"Duruşun düzeldi. Ama gözlerin hâlâ fazla düşünüyor. Bu... kötü bir şey olmayabilir."';
    else if (t.discipline <= 1) text = '"Bileklerin gevşek. Dojodaki saman kukla seni bekliyor."';
    else text = pick(['"Eğitimini ihmal etme."', '"Kılıç bir uzantıdır, {name}. Elin titrerse o da titrer."', 'Takeshi başını sallıyor ve işine dönüyor.'], c);
    if (c.status === 'ronin' && c.chapter >= 8) text = 'Takeshi seni uzun süre süzüyor. "Bir efendin yok. Ama gözlerin hiç bu kadar berrak olmamıştı."';
    return { text, choices: [close] };
  },
  aiko(c) {
    const t = c.traits, f = c.flags;
    let text = t.mercy >= 6 ? '"Bugün pazarda biri senden iyilikle söz etti. Gurur duydum."'
      : t.mercy < 0 ? '"Gözlerin soğumuş, {name}. Bu beni korkutuyor."'
      : pick(['"Yemek hazır olunca seslenirim."', '"Takeshi seni sevdiğini söylemez. Ama her gece kapının önünden geçer."', 'Aiko bir ninni mırıldanıyor.'], c);
    if (f.takeshi === 'enemy') text = 'Aiko\'nun gözleri kızarmış. "İkiniz de benim ailemsiniz. Lütfen..." Cümlesini bitiremiyor.';
    const choices = [];
    const key = `aikoFood${c.chapter}`;
    if (!f[key] && c.chapter <= 7) choices.push({ id: 'food', text: 'Yiyecek bir şey var mı?', fx: { item: { onigiri: 1 }, set: { [key]: 1 } },
      reply: 'Aiko gülümseyerek eline sıcak bir pirinç topu tutuşturuyor. "Kendin ye. Ya da ihtiyacı olana ver."' });
    choices.push(close);
    return { text, choices };
  },
  ren(c) {
    const b = bond(c, 'ren');
    const text = b >= 4 ? '"Hey! Bir tur daha? Bu sefer ben kazanacağım."'
      : b >= 2 ? 'Ren başıyla selam veriyor. "Kötü görünmüyorsun."'
      : b <= -3 ? 'Ren yere tükürüyor ve yüzünü çeviriyor.'
      : b < 0 ? '"Ne bakıyorsun?"' : 'Ren seni süzüyor ama bir şey söylemiyor.';
    return { text, choices: [close] };
  },
  akira(c) {
    const text = c.traits.wisdom >= 7 ? '"Artık soruları benden önce soruyorsun. Bu beni hem sevindiriyor hem korkutuyor."'
      : pick(['"Balıklar bugün nazlı."', '"Bir kılıç ancak onu kınında tutmayı bilen elde güvenlidir."', '"Efendisiz kalmak, kendine efendi olmayı öğrenmektir."'], c);
    return { text, choices: [close] };
  },
  hana(c) {
    const b = bond(c, 'hana'), f = c.flags;
    const text = f.romance ? 'Hana seni görünce işini bırakıp yanına geliyor. "Bugün de yaşıyorsun. Güzel."'
      : b >= 3 ? 'Hana gülümsüyor: "Yine mi yaralandın, yoksa beni görmeye mi geldin?"'
      : pick(['"Burada herkes aynı: hasta ya da sağlıklı."', '"Kaynamış su, temiz bez, sabır. Şifanın sırrı bu kadar."'], c);
    const choices = [];
    if ((c.inventory.bandage || 0) > 0 && !f.gaveHana) choices.push({ id: 'bandage', text: 'Ona bir sargı bezi ver.', fx: { item: { bandage: -1 }, set: { gaveHana: 1 }, bond: { hana: 1 }, t: { mercy: 1 } },
      reply: '"Bunlar burada altından değerli." Hana bezi alıyor ve elini bir an fazla tutuyor.' });
    choices.push(close);
    return { text, choices };
  },
  masanori(c) {
    const t = c.traits;
    const text = c.status === 'child' ? 'Muhafızlar seni avlunun kenarına itiyor. Lord Masanori bir çocuğu fark etmez.'
      : c.status === 'ronin' ? 'Masanori seni görünce dudaklarını büzüyor. "Efendisiz bir köpek. Burada ne arıyorsun?"'
      : t.ambition >= 7 ? '"Gözlerinde hırs var. Bu beni hem eğlendiriyor hem tetikte tutuyor."'
      : t.loyalty >= 7 ? '"Sadık kılıçlarımdan biri. Takeshi iyi yetiştirmiş."' : 'Lord Masanori seni bir an süzüp danışmanlarına dönüyor.';
    return { text, choices: [close] };
  },
  yuki(c) {
    const fate = c.memory?.yuki?.fate;
    const text = !fate ? 'Sıska bir çocuk tezgâhların arasında dolaşıyor, aç gözlerle pirinç toplarına bakıyor.'
      : ['helped', 'gift', 'blame'].includes(fate) ? 'Yuki seni görünce gülümsüyor ve kalabalıkta kayboluyor. Bazı iyilikler sessizce hatırlanır.'
      : fate === 'reported' ? 'Pazardaki çocuklar seni görünce dağılıyor.' : 'Kalabalık her zamanki gibi; kimse sana bakmıyor.';
    const choices = [];
    if (!fate && (c.inventory.onigiri || 0) > 0 && !c.flags.fedYuki) choices.push({ id: 'feed', text: 'Ona bir pirinç topu ver.', fx: { item: { onigiri: -1 }, set: { fedYuki: 1 }, t: { mercy: 1 } },
      reply: 'Çocuk pirinç topunu kapıp kaçıyor; köşeyi dönmeden önce dönüp sana bakıyor.' });
    choices.push(close);
    return { text, choices };
  },
  genzo(c, ctx) {
    const k = ctx.world.kawamura;
    const text = k?.state === 'burned' ? `Genzō'nun gözleri boş. "Ambarlarımız ${k.by} adında bir samurayın elinde yandı. Yeniden kuruyoruz. Hep yeniden kuruyoruz."`
      : k?.state === 'saved' ? `"${k.by} sayesinde hâlâ buradayız. Hayatımız boyunca o ismi unutmayacağız."`
      : c.flags.village === 'proven' ? '"Bizi iftiradan kurtaran samuray! Çocuklarımız senin adınla büyüyecek."'
      : '"Kawamura\'ya hoş geldiniz efendim. Pirincimiz az ama çayımız sıcak."';
    return { text, choices: [close] };
  },
  fuku(c, ctx) {
    const tales = ctx.tales || [];
    const body = tales.length
      ? 'Yaşlı Fuku ateşin başında. "Otur, çocuk. Bu köyün hikâyelerini dinle; çünkü bir gün sen de onlardan biri olacaksın."\n\n' + tales.map(t => `• ${t.text}`).join('\n\n')
      : 'Yaşlı Fuku ateşin başında. "Bu köy henüz yeni hikâyeler bekliyor. Belki de ilki seninki olacak."';
    return { text: body, choices: [close] };
  },
  goro(c, ctx) {
    const k = ctx.world.kawamura;
    let text = c.reputation >= 5 ? '"Duydum ki adil bir samuraymışsın. Tarlam her zaman sana açık."'
      : c.reputation <= -5 ? 'Köylü seni görünce yolunu değiştiriyor ve çocuğunu kolundan çekiyor.'
      : pick(['"Bu yıl pirinç iyi. Savaş olmazsa..."', '"Bir samuray bana selam verdi geçen gün. Hâlâ inanamıyorum."'], c);
    if (k?.state === 'burned' && Math.random() < 0.5) text = `"Kawamura'yı yakan samurayı duydun mu? ${k.by}... Böyle adamlara samuray mı denir?"`;
    return { text, choices: [close] };
  },
  sumi(c) {
    const choices = [];
    if ((c.inventory.koban || 0) >= 2) choices.push({ id: 'buy_tea', text: 'Çay yaprağı al (2 koban).', fx: { item: { koban: -2, tea: 1 } }, reply: '"Uji\'den geldi. En iyisi!"' });
    if ((c.inventory.koban || 0) >= 3) choices.push({ id: 'buy_bandage', text: 'Sargı bezi al (3 koban).', fx: { item: { koban: -3, bandage: 1 } }, reply: '"Umarım ihtiyacın olmaz."' });
    if ((c.inventory.koban || 0) >= 5) choices.push({ id: 'buy_omamori', text: 'Omamori al (5 koban).', fx: { item: { koban: -5, omamori: 1 } }, reply: '"Tapınağın rahibi kutsadı. Kötü kaderi uzak tutar—derler."' });
    choices.push(close);
    const text = `Pazarcı Sumi tezgâhını düzeltiyor. "${repTitle(c.reputation) === 'Bilinmeyen' ? 'Yeni yüz! Bir şey alacak mısın?' : `Ah, ${repTitle(c.reputation).toLocaleLowerCase('tr-TR')} ${c.name}! Ne lazım?`}"`;
    return { text, choices };
  },
  post(c, ctx) {
    const f = c.flags, now = Date.now();
    const key = `train${c.chapter}`;
    if (c.chapter >= 8) return { text: 'Saman kukla, eski günlerin hatırası gibi duruyor.', choices: [close] };
    if ((f[key] || 0) >= 3) return { text: 'Bu dönem için bedenin alabileceği kadar çalıştın. Bir sonraki yaşına kadar bekle.', choices: [close] };
    if (f.trainAt && now - f.trainAt < ctx.trainingCooldownMs) {
      const s = Math.ceil((ctx.trainingCooldownMs - (now - f.trainAt)) / 1000);
      return { text: `Kolların titriyor. Dinlenmelisin. (${s} sn)`, choices: [close] };
    }
    return {
      text: 'Saman kukla, dojonun avlusunda sessizce bekliyor. Üzerinde sayısız kılıç izi.',
      choices: [
        { id: 'train', text: 'Yüz kez kes.', fn: (c2) => { add(c2, { discipline: 1 }); c2.flags[key] = (c2.flags[key] || 0) + 1; c2.flags.trainAt = Date.now(); },
          reply: 'Ter gözlerine akıyor. Yüzüncü kesişte kılıç, ilk kesişte olmadığı kadar sessiz. Biraz daha iyisin.' },
        close,
      ],
    };
  },
};

export { addBond };
