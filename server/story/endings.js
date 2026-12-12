// Sekiz son ve gizli kader sistemi. Bu dosya istemciye asla gönderilmez.
import { bond } from './content.js';

export const ENDINGS = {
  1: { title: 'Son Sadık', status: 'Samuray', survived: false, line: 'Sadakati, kurtuluşu değil kaderi olur.',
       text: 'Surlar çökerken Masanori\'nin önünde duruyorsun. Efendinin hatalarını biliyorsun; Kawamura\'yı, Asagiri\'yi, yanık köyleri. Yine de yerinden kıpırdamıyorsun. Son ok geldiğinde, efendinin hâlâ arkanda olduğunu biliyorsun. Bu sana yetiyor—ya da yettiğine inanıyorsun.' },
  2: { title: 'Kırılmış Onur', status: 'Samuray', survived: false, line: 'Başkalarının gözündeki onurunu korumaya çalışırken kendi hayatını kaybeder.',
       text: 'Kuşatmanın ardından konsey toplanıyor. Geçmişte gömdüğün bir ihanet—bir yalan, kırılmış bir güven—gün yüzüne çıkıyor. Kimse sesini yükseltmiyor; gerek yok. Beyaz bir kimono ve kısa bir kılıç getiriyorlar. Dönemin acımasız onur anlayışı, son sözünü söylüyor.' },
  3: { title: 'Kanlı Taht', status: 'Samuray', survived: false, line: 'Her şeyi kazanırken güvenebileceğin herkesi kaybedersin.',
       text: 'Masanori\'nin tahtına oturuyorsun. Dostlarını birer basamak gibi kullandın ve şimdi en tepedesin. Kutlama gecesi, kadehini en çok güvendiğin kişi dolduruyor. Zehrin tadını alamıyorsun bile. Taht, yeni sahibini bekliyor.' },
  4: { title: 'İsimsiz Adam', status: 'Ronin', survived: false, line: 'Özgürlüğünü kazanır fakat ait olduğu hiçbir yer kalmaz.',
       text: 'Yıllarca yalnız yürüyorsun. Köyler, nehirler, dağ geçitleri. Kimse adını sormuyor; sen de söylemiyorsun. Bir kış günü, kimsenin tanımadığı uzak bir köyde ateşin yükseliyor. Seni gömen köylüler mezar taşına ne yazacaklarını bilmiyorlar.' },
  5: { title: 'İntikamın Bedeli', status: 'Ronin', survived: false, line: 'Geçmişini değiştiremez, geleceğini de geçmişine kurban eder.',
       text: 'Asagiri\'nin intikamını alıyorsun. Masanori ölüyor; emrine uyanlar ölüyor. Kanın ve dumanın içinde, yıllardır taşıdığın yükün kalktığını bekliyorsun. Kalkmıyor. Aldığın yaralar seni şafağa ulaştırmıyor. Son nefesinde aklına gelen, yanık köy değil—Aiko\'nun ninnisi.' },
  6: { title: 'Yarım Kalan Bahar', status: 'Ronin', survived: false, line: 'Sevmeyi öğrenir ama birlikte yaşayacak zamanı bulamaz.',
       text: 'Hana ile dağlara, kimsenin bilmediği bir vadiye gidiyorsunuz. Bir bahar boyunca kiraz ağaçlarının altında yaşıyorsunuz. Ama geçmişte edindiğin düşmanlar unutmaz. Bir gece kapıya dayandıklarında, Hana\'nın önünde duruyorsun. O yaşıyor. Sen, onu korurken ölüyorsun.' },
  7: { title: 'Kardeşin Kılıcı', status: 'Samuray', survived: false, line: 'Bir zamanlar kardeşin olabilecek insan, kaderinin sonunu yazar.',
       text: 'Ren, yanan avlunun ortasında seni bekliyor. Yıllar boyunca biriken kıskançlık, yanlış anlaşılmalar ve ihanetler iki kılıç arasındaki son mesafeye sığıyor. Bir zamanlar aynı dojonun tozunda büyüdüğünüz adamın kılıcı, son hamleyi yapıyor.' },
  8: { title: 'Kılıcın Ötesinde', status: 'Ronin', survived: true, line: 'Bir efendisi yoktur ama ilk kez kendi hayatının sahibidir.',
       text: 'Kılıcını kınına koyuyorsun. Babanın geçmişini biliyorsun ama intikama teslim olmadın. Yanlış emirleri sorguladın. Ren yanında, sırtını kolluyor. Yıllar önce yardım ettiğin insanlar, en karanlık saatte sana yol açıyor. Kalenin alevlerini arkanda bırakıp kendi yolunu seçiyorsun. Kılıcını taşımaya devam ediyorsun; ama artık hayatını savaşmak için yaşamıyorsun.' },
};

export const SURVIVAL_QUOTE = 'Bütün hayatın boyunca nasıl samuray olacağını öğrendin. Hayatta kalabilmek içinse nasıl insan olacağını öğrenmen gerekti.';

// ctx.helpersReal = güvendiği gerçek oyuncu dostları, ctx.swornEnemies = ona yemin etmiş gerçek düşmanlar
export function fateConditions(c, ctx) {
  const f = c.flags;
  const renEnemy = !!f.renEnemy || bond(c, 'ren') <= -3;
  const exposure = (!!f.secretDisobey && !f.renKeepsSecret) || (f.betrayedPlayer || 0) > 0 || (f.betrayal || 0) > 0;
  const helpers = (f.helperYuki ? 1 : 0) + (['evacuated', 'proven'].includes(f.village) ? 1 : 0) + (ctx.helpersReal || 0);
  return {
    renNotEnemy: !renEnemy,
    fullTruth: !!f.fullTruth,
    savedInnocent: (f.innocentSaved || 0) >= 1,
    akiraHeard: (f.akira || 0) >= 2,
    trained: (c.traits.discipline || 0) >= 6,
    revengeControlled: !f.revenge,
    questionedOrders: (f.questioned || 0) >= 2,
    renouncedPower: f.c6 !== 'usurp' && (c.traits.ambition || 0) < 9,
    helpersOutnumberEnemies: helpers > (ctx.swornEnemies || 0),
    noExposedBetrayal: !exposure,
    _renEnemy: renEnemy, _exposure: exposure,
  };
}

export function resolveFate(c, choiceId, ctx) {
  const k = fateConditions(c, ctx);
  const all = ['renNotEnemy', 'fullTruth', 'savedInnocent', 'akiraHeard', 'trained', 'revengeControlled', 'questionedOrders', 'renouncedPower', 'helpersOutnumberEnemies', 'noExposedBetrayal'].every(x => k[x]);
  let ending;
  switch (choiceId) {
    case 'throne': ending = 3; break;
    case 'revenge': ending = 5; break;
    case 'hana': ending = 6; break;
    case 'alone': ending = 4; break;
    case 'loyal': ending = k._exposure ? 2 : k._renEnemy ? 7 : 1; break;
    case 'path':
      if (all) ending = 8;
      else if (k._renEnemy) ending = 7;
      else if (k._exposure) ending = 2;
      else if (!k.revengeControlled) ending = 5;
      else ending = 4;
      break;
    default: ending = 4;
  }
  return { ending, conditions: k };
}
