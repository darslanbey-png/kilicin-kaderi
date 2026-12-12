// Kılıcın Kaderi — hikâye içeriği (yalnızca sunucuda). İstemci yalnızca metni ve seçenek metinlerini görür.
// Seçenek alanları:
//   when(c,ctx)  → seçenek görünür mü        fx → { t:{özellik}, set, inc, bond, mem, item, rep, status, clan, chron }
//   fn(c,ctx)    → özel mantık; string dönerse cevap metni olur
//   reply        → NPC'nin cevabı (string | fn)
//   next         → sonraki sahne (string | fn)    then → aynı sahnede sonraki düğüm    final → kader çözümü

export const bond = (c, npc) => c.memory?.[npc]?.bond || 0;
const F = (c) => c.flags;

export const CHAPTER_INTROS = {
  1: 'Kış sona ererken Takeshi\'nin evinde uyanıyorsun. Yedi yaşındasın. Kılıcın ağırlığını henüz bilmiyorsun; ama insanların bakışlarının ağırlığını şimdiden biliyorsun.',
  2: 'Yıllar geçti. Ellerin bokkenin sapına alıştı, avuçlarında nasırlar belirdi. Artık kiminle vakit geçireceğini kendin seçebiliyorsun.',
  3: 'On beş yaşındasın. Genpuku—yetişkinliğe geçiş töreni—yaklaşıyor. Bir çocuğun saçı kesilecek, bir savaşçının adı verilecek.',
  4: 'On sekiz yaşındasın ve Kageyama\'nın kılıcısın. İlk gerçek emrin, kanla yazılmış bir mühür gibi seni bekliyor.',
  5: 'Bazı sırlar mezara gömülmez; yalnızca bekler. Takeshi\'nin sırrı, yirmi yıldır seni bekliyordu.',
  6: 'Kalenin duvarlarında fısıltılar dolaşıyor. Lord Masanori\'nin düşmanları harekete geçti. Herkes bir taraf seçecek—sen de.',
  7: 'Sonbaharın son günü. Akçaağaçlar kan rengi. Geçmişte verdiğin her söz, kurtardığın her hayat, kırdığın her kalp bu gece kapını çalacak.',
};

export const SCENES = {
  // ───────────────────────────── BÖLÜM I ─────────────────────────────
  c1_intro: {
    chapter: 1, objective: 'Evin önünde Takeshi seni bekliyor. Onunla konuş.', talk: { takeshi: 'start' },
    nodes: {
      start: {
        text: 'Takeshi avluda, elinde bir bokken ile seni bekliyor. Şafak henüz sökmemiş.\n\n"Bir samurayın günü güneşten önce başlar, {name}. Bugün sana ilk dersimi vereceğim: Önce eğil."',
        choices: [
          { id: 'bow', text: 'Derin bir saygıyla eğil.', fx: { t: { discipline: 1, loyalty: 1 } },
            reply: 'Takeshi başını hafifçe sallıyor. Bir an, gözlerinde gülümsemeye benzer bir şey belirip kayboluyor.\n\n"Dojoya git. Ren ve diğer çocuklar orada."', next: 'c1_ren' },
          { id: 'ask', text: '"Neden eğilmem gerekiyor, baba?"', fx: { t: { wisdom: 1 }, mem: { takeshi: { curious: 1 } } },
            reply: '"Çünkü eğilmeyi bilmeyen, ne zaman dik durması gerektiğini de bilmez."\n\nBir süre susuyor. "Dojoya git. Ren seni bekliyor."', next: 'c1_ren' },
        ],
      },
    },
  },
  c1_ren: {
    chapter: 1, objective: 'Dojoya git ve Ren ile karşılaş.', talk: { ren: 'start' },
    nodes: {
      start: {
        text: 'Dojonun kapısında Ren, kollarını kavuşturmuş bekliyor. Arkasındaki çocuklar kıkırdıyor.\n\n"Sen gerçek bir samuray ailesinden değilsin. Takeshi seni yanık bir köyde bulmuş, sokak köpeği gibi. Ne kadar eğitim alırsan al, hiçbir zaman samuray olamayacaksın."',
        choices: [
          { id: 'fight', text: 'Ren\'in üstüne atıl.', fx: { t: { discipline: 1, honor: -1, ambition: 1 }, bond: { ren: -2 }, mem: { ren: { c1: 'fight' } } },
            reply: 'Tozun içinde yuvarlanıyorsunuz. Hoca sizi ayırdığında ikinizin de dudağı kanıyor. Ren sana bakıyor; gözlerinde nefretten çok şaşkınlık var. Bunu unutmayacak.', next: 'c1_aiko' },
          { id: 'silent', text: 'Hiçbir şey söyleme. Eğitimine devam et.', fx: { t: { discipline: 2, honor: 1 }, mem: { ren: { c1: 'silent' } } },
            reply: 'Sözlerini duymamış gibi bokkenini alıp kalıplara başlıyorsun. Ren bir süre seni izliyor, sonra sessizce kendi yerine dönüyor. Bu sessizlik onu kızdırdı mı, düşündürdü mü—bilemiyorsun.', next: 'c1_aiko' },
          { id: 'complain', text: 'Babana şikâyet et.', fx: { t: { loyalty: 1, discipline: -1 }, bond: { ren: -1 }, mem: { ren: { c1: 'tattle' }, takeshi: { c1: 'complain' } } },
            reply: 'Takeshi seni dinliyor, sonra yalnızca şunu söylüyor: "Bir samuray savaşlarını babasına taşımaz." Ertesi gün Ren cezalandırılıyor. Dojoda herkes kimin yüzünden olduğunu biliyor.', next: 'c1_aiko' },
          { id: 'talk', text: '"Neden böyle düşünüyorsun?" diye sor.', fx: { t: { wisdom: 2, mercy: 1 }, bond: { ren: 2 }, mem: { ren: { c1: 'talk' } } },
            reply: 'Ren bocalıyor. Kimse ona bunu sormamış.\n\n"Babam... babam soyun her şey olduğunu söylüyor. Soyun yoksa hiçbir şeyin yok." Bir an susuyor. "Ama sen kılıcı benden iyi tutuyorsun." Sonra arkasını dönüp gidiyor.', next: 'c1_aiko' },
        ],
      },
    },
  },
  c1_aiko: {
    chapter: 1, objective: 'Eve dön. Aiko seni bekliyor.', talk: { aiko: 'start' },
    nodes: {
      start: {
        text: 'Akşam. Aiko mutfakta; yüzündeki ifadeden dojoda olanları duyduğunu anlıyorsun.\n\n"Gel otur. Bugün ağır bir gündü, değil mi?"',
        choices: [
          { id: 'belong', text: '"Ben gerçekten bu ailenin bir parçası mıyım?"', fx: { t: { wisdom: 1 }, mem: { aiko: { asked: 'belong' } } },
            reply: 'Aiko ellerini ellerinin üstüne koyuyor. "Kan bir aileyi başlatır, {name}. Ama onu sürdüren sevgidir. Sen benim çocuğumsun. Bunu sana kimse söyletmesin—Takeshi bile."\n\nSon sözleri, söylemek istemediği bir şeyin gölgesi gibi havada kalıyor.', next: 'c2_free' },
          { id: 'strong', text: '"Daha güçlü olacağım. Kimse bana bir daha böyle bakamayacak."', fx: { t: { ambition: 1, discipline: 1 } },
            reply: 'Aiko\'nun yüzünde hüzünlü bir gülümseme. "Güç insanları susturur, {name}. Ama onları sana yaklaştırmaz. Bunu unutma."', next: 'c2_free' },
          { id: 'help', text: 'Hiçbir şey söyleme; Aiko\'ya yemekte yardım et.', fx: { t: { mercy: 1, loyalty: 1 }, item: { onigiri: 1 } },
            reply: 'Birlikte pirinç yıkıyorsunuz. Aiko sana küçükken söylediği bir ninniyi mırıldanıyor. Yemekten sonra eline sıcak bir pirinç topu tutuşturuyor. "Yarın için." Bazen kelimelere gerek yoktur.', next: 'c2_free' },
        ],
      },
    },
  },

  // ───────────────────────────── BÖLÜM II ─────────────────────────────
  c2_free: {
    chapter: 2,
    objective: (c) => `Boş zamanını kiminle geçireceğini seç: Takeshi (ev), Aiko (ev), Akira (nehir kıyısı) ya da Hana (şifahane). (${F(c).freeTime || 0}/3)`,
    talk: { takeshi: 'takeshi', aiko: 'aiko', akira: 'akira', hana: 'hana' },
    nodes: {
      takeshi: {
        text: 'Takeshi seni avluya çağırıyor. "Bugün ne çalışacaksın? Kılıç mı, ok mu?"',
        choices: [
          { id: 'sword', text: 'Kılıç.', fx: { t: { discipline: 2, loyalty: 1 }, inc: { freeTime: 1, trainTakeshi: 1 } },
            reply: 'Saatlerce aynı kesişi tekrarlıyorsun. Akşam Takeshi tek kelime söylüyor: "Daha iyi." Ondan duyduğun en sıcak söz bu.', next: freeNext },
          { id: 'bow', text: 'Okçuluk.', fx: { t: { discipline: 1, wisdom: 1 }, inc: { freeTime: 1, trainTakeshi: 1 } },
            reply: '"Ok, onu bırakan elin sabrını taşır," diyor Takeshi. Hedefin ortasına ilk kez isabet ettiğinde arkasını dönüyor—ama omuzlarının gevşediğini görüyorsun.', next: freeNext },
        ],
      },
      aiko: {
        text: 'Aiko bahçede, avucunda kanadı kırık bir serçe tutuyor.',
        choices: [
          { id: 'heal', text: 'Birlikte serçeyi iyileştirin.', fx: { t: { mercy: 2 }, inc: { freeTime: 1 } },
            reply: 'Günlerce serçeyi besliyorsunuz. Bir sabah kanatlarını çırpıp uçuyor. "Bir hayatı kurtarmak," diyor Aiko, "bin hayat almaktan daha zordur. Ve daha değerlidir."', next: freeNext },
          { id: 'ask', text: 'Neden hep babanla tartıştığını sor.', fx: { t: { wisdom: 1, mercy: 1 }, inc: { freeTime: 1 }, mem: { aiko: { askedTakeshi: 1 } } },
            reply: '"Çünkü bazen sevdiğin birini korumanın tek yolu, ona hayır demektir." Gözlerini kaçırıyor. "Bir gün anlayacaksın."', next: freeNext },
        ],
      },
      akira: {
        text: 'Nehir kıyısında, eski bir zırhın üstüne oturmuş bir ronin balık tutuyor. Kınındaki kılıç çizik içinde.\n\n"Takeshi\'nin evlatlığı, ha? Otur. Balıklar acele edenleri sevmez."',
        choices: [
          { id: 'lord', text: '"Efendisi yanlış yaparsa bir samuray ne yapmalı?"', fx: { t: { wisdom: 2 }, inc: { freeTime: 1, akira: 1 } },
            reply: 'Akira uzun süre suya bakıyor. "Benim efendim yanlış yaptı. Ben itaat ettim. Şimdi ne efendim var ne onurum. Körü körüne sadakat, gözlerini başkasına emanet etmektir, evlat. Gözlerini kimseye verme."', next: freeNext },
          { id: 'past', text: '"Neden bir efendin yok?"', fx: { t: { wisdom: 1, mercy: 1 }, inc: { freeTime: 1, akira: 1 }, mem: { akira: { askedPast: 1 } } },
            reply: '"Çünkü efendimi kaybettiğim gece, babanla da tanıştım." Daha fazlasını söylemiyor. Oltasını toplayıp gidiyor; ama ertesi gün yine aynı yerde, seni bekliyor.', next: freeNext },
        ],
      },
      hana: {
        text: 'Şifahanede senin yaşlarında bir kız—Hana—yaralı bir oduncunun bacağını sarıyor. "Orada dikilme, şu bezi tut!"',
        choices: [
          { id: 'help', text: 'Ona yardım et.', fx: { t: { mercy: 1, wisdom: 1 }, bond: { hana: 1 }, inc: { freeTime: 1 } },
            reply: 'Ellerin kan içinde kalıyor ama titremiyor. Hana sana şaşkınlıkla bakıyor. "Kılıç tutan eller bunu da yapabiliyormuş demek." Gülüyor; sen de gülüyorsun.', next: freeNext },
          { id: 'ask', text: '"Düşman askerlerini de neden tedavi ediyorsun?"', fx: { t: { mercy: 2 }, bond: { hana: 1 }, inc: { freeTime: 1 } },
            reply: '"Kan herkeste aynı renk akar. Bunu dojonuzda öğretmiyorlar mı?" Sesi sert ama gözleri yumuşak. "Yarın da gel. Ellerine ihtiyacım var."', next: freeNext },
        ],
      },
    },
  },
  c2_thief: {
    chapter: 2, objective: 'Pazar yerinde bir kargaşa var. Pazara git.', talk: { yuki: 'start' },
    nodes: {
      start: {
        text: 'Pazarda bir kargaşa. Senden birkaç yaş küçük, sıska bir çocuk bir tezgâhtan pirinç topu çalmış; köşede titreyerek yiyor. Klanın yasası açık: hırsızlık cezalandırılır.\n\nÇocuk seni görünce donup kalıyor. "Lütfen... üç gündür bir şey yemedim."',
        choices: [
          { id: 'report', text: 'Çocuğu muhafızlara teslim et.', fx: { t: { loyalty: 1, mercy: -2 }, set: { child: 'reported' }, mem: { yuki: { fate: 'reported' } } },
            reply: 'Muhafızlar çocuğu kolundan sürükleyerek götürüyor. Arkasına dönüp sana bakıyor. O bakışı yıllarca unutamayacaksın. O da seni unutmayacak.', next: 'c3_spar' },
          { id: 'help', text: 'Ona gizlice yiyecek ver ve kaçması için yol göster.', fx: { t: { mercy: 2, wisdom: 1 }, set: { child: 'helped' }, inc: { innocentSaved: 1 }, mem: { yuki: { fate: 'helped' } } },
            reply: '"Arka yoldan git, tapınağın oradan." Çocuk adını fısıldıyor: "Yuki." Sonra kalabalıkta kayboluyor.', next: 'c3_spar' },
          { id: 'give', text: 'Kendi pirinç topunu ona ver.', when: (c) => (c.inventory.onigiri || 0) > 0,
            fx: { t: { mercy: 3 }, item: { onigiri: -1 }, set: { child: 'helped' }, inc: { innocentSaved: 1 }, mem: { yuki: { fate: 'gift' } }, rep: 1 },
            reply: 'Çocuk yemeği şaşkınlıkla alıyor. "Neden?" Cevap veremiyorsun. "Ben Yuki," diyor. "Bunu unutmayacağım." Tezgâhın sahibi olanları görüyor ve başını sallayıp susuyor.', next: 'c3_spar' },
          { id: 'blame', text: 'Suçu üstlen: "O pirinci ben aldım."', fx: { t: { honor: 2, mercy: 2, discipline: 1 }, set: { child: 'blame' }, inc: { innocentSaved: 1 }, mem: { yuki: { fate: 'blame' }, takeshi: { c2: 'blame' } }, rep: 1 },
            reply: 'Takeshi seni bütün gece avluda, yağmurun altında diz çöktürüyor. Sabaha karşı yanına geliyor, omuzlarına bir pelerin örtüyor ve tek kelime etmeden gidiyor. Çocuk—adı Yuki\'ydi—çoktan kasabadan ayrılmıştı.', next: 'c3_spar' },
          { id: 'ignore', text: 'Görmezden gel ve yoluna devam et.', fx: { t: { mercy: -1 }, set: { child: 'ignored' }, mem: { yuki: { fate: 'ignored' } } },
            reply: 'Arkanda bir bağırış duyuyorsun ama dönmüyorsun. Neler olduğunu hiçbir zaman öğrenemeyeceksin.', next: 'c3_spar' },
        ],
      },
    },
  },

  // ───────────────────────────── BÖLÜM III ─────────────────────────────
  c3_spar: {
    chapter: 3, objective: 'Dojoda son sınav: Ren ile dövüşeceksin.', talk: { ren: 'start' },
    nodes: {
      start: {
        text: (c) => {
          const b = bond(c, 'ren');
          const mood = b >= 2 ? 'Ren sana hafifçe gülümsüyor; çocukluğunuzdan kalan bir ortaklık var aranızda.'
            : b <= -2 ? 'Ren\'in gözlerinde çocukluktan kalma bir kin parlıyor.' : 'Ren yüzünü okunmaz tutuyor.';
          return `Yıllar geçti. Ren artık senden bir baş uzun. Takeshi ikinizi dojonun ortasına çağırıyor: "Genpuku'dan önce son sınav. Bokkenleri alın."\n\n${mood}`;
        },
        choices: [
          { id: 'honor', text: 'Onurla dövüş, elinden gelenin en iyisini yap.',
            fn: (c) => {
              c.flags.spar = c.traits.discipline >= 4 ? 'won' : 'lost';
              if (c.flags.spar === 'won') {
                add(c, { discipline: 2, honor: 1 }); addBond(c, 'ren', bond(c, 'ren') >= 0 ? 1 : -1);
                return 'Yılların disiplini bileklerinde. Üçüncü hamlede Ren\'in bokkeni yere düşüyor. Ren bir an sana bakıyor, sonra—beklemediğin şekilde—eğiliyor. Takeshi\'nin dudaklarında belli belirsiz bir gurur.';
              }
              add(c, { discipline: 1, honor: 1 });
              return 'Ren daha hızlı. Bokkeni boynunun bir parmak ötesinde duruyor. "Bir daha," diyorsun. Takeshi başını sallıyor: "Yenilgiyi kabul edebilen, öğrenebilir." Eğitimine daha çok vakit ayırmalısın.';
            }, next: 'c3_question' },
          { id: 'yield', text: 'Ren\'in kazanmasına izin ver.', fx: { t: { mercy: 1, ambition: -1 }, bond: { ren: 1 }, set: { spar: 'yield' } },
            reply: 'Son hamlede bilerek açık veriyorsun. Ren kazanıyor—ama gözlerinde zafer yok. Dojodan çıkarken bileğini yakalıyor: "Bir daha bana acıma." Sesi öfkeli; ama ertesi gün seninle birlikte çalışmaya geliyor.', next: 'c3_question' },
          { id: 'trick', text: 'Hileyle kazan: gözüne toz at.', fx: { t: { ambition: 2, honor: -2, discipline: 1 }, bond: { ren: -3 }, set: { spar: 'trick' }, rep: -1 },
            reply: 'Kazanıyorsun. Takeshi hiçbir şey söylemiyor; bu, bağırmasından daha kötü. Ren yerden kalkarken fısıldıyor: "Bunu sana ödeteceğim."', next: 'c3_question' },
          { id: 'together', text: 'Dövüşten önce teklif et: "Kim kazanırsa kazansın, sonra birlikte çalışalım."', when: (c) => bond(c, 'ren') >= 1,
            fx: { t: { discipline: 1, wisdom: 1 }, bond: { ren: 2 }, set: { spar: 'together' } },
            reply: 'Ren kaşlarını kaldırıyor, sonra sırıtıyor. "Anlaştık. Ama kaybedeceksin." Dövüş uzun sürüyor ve kimse kazanmıyor. O akşam dojo kapanana kadar birlikte çalışıyorsunuz.', next: 'c3_question' },
        ],
      },
    },
  },
  c3_question: {
    chapter: 3, objective: 'Törenden önce Takeshi seninle konuşmak istiyor.', talk: { takeshi: 'start' },
    nodes: {
      start: {
        text: 'Takeshi, törenden önceki gece seni yanına çağırıyor. Önünde kınında bir katana duruyor. Uzun süre konuşmuyor.\n\n"Bir gün sana yanlış olduğunu bildiğin bir emir verirsem, bana itaat eder misin?"',
        choices: [
          { id: 'obey', text: '"Sen benim babamsın. Sana her zaman itaat ederim."', fx: { t: { loyalty: 3 }, set: { obedience: 'blind' }, mem: { takeshi: { answer: 'Sen benim babamsın. Sana her zaman itaat ederim.' } } },
            reply: 'Takeshi uzun süre sana bakıyor. "Bu cevabı vermeni hem istiyordum hem de bundan korkuyordum."', next: 'c3_genpuku' },
          { id: 'honor', text: '"Onuruma aykırı bir emri yerine getirmem."', fx: { t: { honor: 2 }, inc: { questioned: 1 }, mem: { takeshi: { answer: 'Onuruma aykırı bir emri yerine getirmem.' } } },
            reply: '"İyi. Ama onurun da bir efendi olabilir, {name}. Ona da körü körüne hizmet etme."', next: 'c3_genpuku' },
          { id: 'reason', text: '"Önce nedenini öğrenmek isterim."', fx: { t: { wisdom: 2 }, inc: { questioned: 1 }, mem: { takeshi: { answer: 'Önce nedenini öğrenmek isterim.' } } },
            reply: (c) => (F(c).akira || 0) > 0
              ? 'Takeshi\'nin yüzünde nadir bir ifade beliriyor: gurur. "Akira sana iyi bir şey öğretmiş." Akira ile konuştuğunu bildiğini bilmiyordun.'
              : '"Soru sormayı kim öğretti sana? Aiko mu?" Sesi sert, ama başını onaylar gibi sallıyor.', next: 'c3_genpuku' },
          { id: 'free', text: '"Kimsenin emri altında yaşamak istemiyorum."', fx: { t: { ambition: 1, loyalty: -2, wisdom: 1 }, set: { independent: 1 }, mem: { takeshi: { answer: 'Kimsenin emri altında yaşamak istemiyorum.' } } },
            reply: '"O zaman bir gün yalnız kalacaksın. Bunun bedelini ödemeye hazır ol." Sesi sert; ama elleri titriyor.', next: 'c3_genpuku' },
        ],
      },
    },
  },
  c3_genpuku: {
    chapter: 3, objective: 'Kageyama kalesine git: Genpuku töreni seni bekliyor. (Kuzey köprüsünden geç.)', talk: { masanori: 'start' },
    nodes: {
      start: {
        text: 'Kale avlusunda Lord Masanori, diz çökmüş gençlere yukarıdan bakıyor. Takeshi\'nin elinde kınında bir katana.\n\n"Takeshi\'nin evlatlığı. Kanını bilmiyoruz. Ama Takeshi senin için kefil oldu. Bugünden sonra Kageyama\'nın kılıcısın. Yeminini et."',
        choices: [
          { id: 'oath', text: '"Hayatım Kageyama klanına aittir."', fx: { t: { loyalty: 2 }, set: { oath: 'lord' } },
            reply: 'Masanori başını sallıyor. Takeshi katanayı ellerine bırakıyor; parmakları bir an seninkilere değiyor. Artık bir samuraysın.', next: 'c4_order' },
          { id: 'protect', text: '"Kılıcım zayıfları korumak için kınından çıkacak."', fx: { t: { honor: 2, mercy: 1 }, set: { oath: 'weak' } },
            reply: 'Masanori\'nin dudaklarında soğuk bir gülümseme. "Güzel sözler. Bakalım ilk emrimde de aynı şeyi söyleyecek misin." Takeshi katanayı ellerine bırakıyor. Artık bir samuraysın.', next: 'c4_order' },
          { id: 'rank', text: '"Size hizmet edeceğim—ve bir gün yanınızda oturacağım."', fx: { t: { ambition: 3 }, set: { oath: 'rank' } },
            reply: 'Avluda bir uğultu. Masanori ise ilk kez gerçekten ilgiyle bakıyor sana. "Hırs. Kullanılabilir bir şey." Artık bir samuraysın.', next: 'c4_order' },
        ],
      },
    },
  },

  // ───────────────────────────── BÖLÜM IV ─────────────────────────────
  c4_order: {
    chapter: 4, objective: 'Lord Masanori seni huzuruna çağırıyor. Kaleye git.', talk: { masanori: 'start' },
    nodes: {
      start: {
        text: 'Lord Masanori\'nin yanında kurnaz yüzlü danışmanı Sadamori duruyor.\n\n"Kawamura köyü düşman Asagiri artıklarına pirinç ve barınak veriyor. Köyü cezalandıracaksın: ambarları yak, köy yaşlısını bana getir. Gerekirse kılıcını kullan."',
        choices: [
          { id: 'accept', text: 'Eğil ve emri kabul et.', fx: { t: { loyalty: 1 } },
            reply: '"Güzel." Sadamori memnun bir şekilde gülümsüyor. Kawamura, güney köprüsünün ötesinde.', next: 'c4_village' },
          { id: 'evidence', text: '"Lordum, bu suçlamanın kanıtı nedir?"', fx: { t: { wisdom: 1, honor: 1, loyalty: -1 }, inc: { questioned: 1 }, set: { evidenceAsked: 1 } },
            reply: 'Sadamori\'nin yüzü geriliyor. Masanori seni süzüyor. "Kanıt, benim sözümdür. Git." Ama Sadamori\'nin alnındaki teri fark ettin. Kawamura, güney köprüsünün ötesinde.', next: 'c4_village' },
        ],
      },
    },
  },
  c4_village: {
    chapter: 4, objective: 'Güney köprüsünden geç ve Kawamura köyüne git. Köy yaşlısı Genzō ile konuş.', talk: { genzo: 'start' },
    nodes: {
      start: {
        text: (c, ctx) => {
          const k = ctx.world.kawamura;
          const pre = k?.state === 'burned' && k.byId !== c.id
            ? `Kawamura'ya vardığında köyün yarısının kömüre döndüğünü görüyorsun. Köylüler ${k.by} adında bir samuraydan söz ediyor; senden önce gelmiş, senden önce karar vermiş. Kalanlar yeniden çatı örmeye çalışıyor.\n\n`
            : k?.state === 'saved' && k.byId !== c.id ? `Köylüler kapıda seni ürkek ama umutlu karşılıyor. "${k.by} adında bir samuray bizi bir kez kurtardı. Sen de onun gibi misin?"\n\n` : '';
          return `${pre}Kawamura küçük, yoksul bir köy. Çocuklar tarlada oynuyor. Köy yaşlısı Genzō kılıcını görünce yere kapanıyor:\n\n"Biz kimseye ihanet etmedik efendim. Asagiri askerleri buradan geçti, evet—ama silah zoruyla pirincimizi aldılar."`;
        },
        choices: [
          { id: 'burn', text: 'Emri uygula: ambarları ateşe ver.', fx: { t: { loyalty: 2, mercy: -3, ambition: 1, honor: -1 }, set: { village: 'burned' }, rep: -3 },
            fn: (c, ctx) => { ctx.events.push({ type: 'village', state: 'burned' }); ctx.events.push({ type: 'chronicle', kind: 'village', text: `{date}: ${c.name}, Lord Masanori'nin emriyle Kawamura'nın ambarlarını ateşe verdi.` }); },
            reply: 'Alevler gökyüzünü turuncuya boyuyor. Bir kadının çığlığı. Genzō\'yu zincirle kaleye götürüyorsun. Yol boyunca tek kelime etmiyor; etmesine gerek yok.', next: 'c4_report' },
          { id: 'refuse', text: 'Emri reddet ve köyü terk et.', fx: { t: { honor: 2, loyalty: -2 }, inc: { questioned: 1 }, set: { village: 'refused' }, rep: 1 },
            reply: 'Kılıcını kınında bırakıyorsun. "Burada cezalandırılacak kimse yok." Kaleye eli boş döneceksin. Bunun bir bedeli olacak.', next: 'c4_report' },
          { id: 'evacuate', text: 'Köylüleri gece gizlice kaçır; ambarları boşken yak.', fx: { t: { mercy: 3, wisdom: 1, loyalty: -1 }, set: { village: 'evacuated', secretDisobey: 1 }, inc: { innocentSaved: 1 } },
            fn: (c, ctx) => { ctx.events.push({ type: 'village', state: 'saved' }); },
            reply: 'Gece boyunca köylüleri ormana taşıyorsun. Şafakta boş ambarlar yanıyor. Kaleye "emir yerine getirildi" diyeceksin. Bu bir yalan—ve yalanlar sabırlıdır.', next: 'c4_report' },
          { id: 'investigate', text: 'Suçlamayı araştır: köyü ve ambarları incele.', fx: { t: { wisdom: 3, honor: 1 }, inc: { questioned: 1, innocentSaved: 1 }, set: { village: 'proven' } },
            reply: 'Üç gün boyunca köyü dolaşıyorsun. Ambarın yanında, Asagiri askerlerine geçiş izni veren mühürlü bir mektup buluyorsun. Mühür köyün değil—danışman Sadamori\'nin. Kanıtı kuşağına saklıyorsun.', next: 'c4_report' },
        ],
      },
    },
  },
  c4_report: {
    chapter: 4, objective: 'Kaleye dön ve Lord Masanori\'ye rapor ver.', talk: { masanori: 'start' },
    nodes: {
      start: {
        text: (c) => ({
          burned: '"İyi iş." Masanori önüne bir kese altın atıyor. Sadamori gülümsüyor. Kapının yanında duran Ren, gözlerini senden kaçırıyor.',
          refused: 'Masanori ayağa kalkıyor. "Emrimi reddettin." Bir an kılıcına uzanacak sanıyorsun. Takeshi araya giriyor ve senin için diz çöküyor. "Cezasını ben çekerim, lordum." Masanori uzun süre ikinize bakıyor.',
          evacuated: `"Köy yandı mı?" "Evet, lordum." Masanori başını sallıyor. ${bond(c, 'ren') >= 2 ? 'Ren kapının yanında duruyor; o gece köyün yakınındaydı. Göz göze geldiğinizde hafifçe başını sallıyor. Sırrın onda güvende.' : 'Ren kapının yanında duruyor; o gece köyün yakınındaydı. Bakışları üzerinde. Bir şey biliyor.'}`,
          proven: 'Mektubu Masanori\'nin önüne koyuyorsun. Avlu buz kesiyor. Sadamori dizlerinin üstüne çöküyor. Masanori mührü uzun süre inceliyor. "Bunu herkesin önünde yapmamalıydın," diyor sonunda. "Ama haklısın."',
        }[F(c).village] || 'Masanori seni bekliyor.'),
        choices: [
          { id: 'take', text: 'Keseyi al.', when: (c) => F(c).village === 'burned', fx: { t: { ambition: 1 }, item: { koban: 30 } },
            reply: 'Altınlar ağır. Daha ağır olan başka bir şey var ama adını koyamıyorsun.', next: 'c5_akira' },
          { id: 'return', text: 'Keseyi geri ver: "Bunun için ödül istemem."', when: (c) => F(c).village === 'burned', fx: { t: { honor: 1 } },
            reply: 'Masanori omuz silkiyor. "Nasıl istersen." Sadamori keseyi kendi koluna sokuyor.', next: 'c5_akira' },
          { id: 'accept', text: 'Cezayı kabul et.', when: (c) => F(c).village === 'refused', fx: { t: { discipline: 1, loyalty: 1 } },
            reply: 'Bir yıl boyunca kale surlarında nöbet tutuyorsun. Takeshi seni bir kez bile ziyaret etmiyor; ama her gece nöbet kulübende sıcak bir yemek buluyorsun.', next: 'c5_akira' },
          { id: 'defy', text: '"Yanlış bir emre uymadım. Pişman değilim."', when: (c) => F(c).village === 'refused', fx: { t: { honor: 1, loyalty: -1 }, set: { masanoriGrudge: 1 }, rep: 1 },
            reply: 'Masanori\'nin gözleri kısılıyor. "Takeshi\'nin hatırına bugün yaşıyorsun." Avludaki birkaç genç samuray sana yeni bir saygıyla bakıyor.', next: 'c5_akira' },
          { id: 'leave', text: 'Eğil ve huzurdan çık.', when: (c) => F(c).village === 'evacuated',
            fn: (c) => { if (bond(c, 'ren') >= 2) c.flags.renKeepsSecret = 1; },
            reply: 'Avludan çıkarken kalbin hızla atıyor. Köylüler yaşıyor. Şimdilik bu yeter.', next: 'c5_akira' },
          { id: 'ok', text: 'Başını eğ.', when: (c) => F(c).village === 'proven', fx: { t: { honor: 1 }, item: { koban: 20 }, rep: 3 },
            fn: (c, ctx) => { ctx.events.push({ type: 'village', state: 'saved' }); ctx.events.push({ type: 'chronicle', kind: 'village', text: `{date}: ${c.name}, Kawamura köyünü iftiradan kurtardı ve hain danışman Sadamori'nin mührünü Lord Masanori'nin önüne koydu.` }); },
            reply: 'Sadamori o gece kaleden kayboluyor. Kawamura ayakta kalıyor. Köylüler senin adını çocuklarına anlatacak.', next: 'c5_akira' },
        ],
      },
    },
  },

  // ───────────────────────────── BÖLÜM V ─────────────────────────────
  c5_akira: {
    chapter: 5, objective: 'Akira seni nehir kıyısında arıyormuş.', talk: { akira: 'start' },
    nodes: {
      start: {
        text: 'Akira\'yı nehir kıyısında, her zamankinden yaşlı buluyorsun.\n\n"Gel otur. Sana uzun zamandır söylemem gereken bir şey var. Yirmi yıl önce Asagiri klanı bir gecede yok edildi. Ben o gece Asagiri\'nin samurayıydım. Ve Takeshi... Takeshi oradaydı. Kageyama\'nın saflarında."\n\nDurup sana bakıyor. "Yanık köyde bulunan bebek. Sence kimin bebeğiydi?"',
        choices: [
          { id: 'listen', text: '"Her şeyi anlat."', fx: { t: { wisdom: 1 }, inc: { akira: 1 } },
            reply: '"Gerisini ben anlatamam; benim payıma düşen kısım değil. Takeshi\'ye sor. Ama öfkeyle sorma—öfkeyle sorulan soruya verilen cevap duyulmaz."', next: 'c5_truth' },
          { id: 'angry', text: '"Yalan söylüyorsun!"', fx: { t: { ambition: 1 } },
            reply: '"Belki." Akira oltasını suya atıyor. "Takeshi\'ye sor. O zaman öğrenirsin."', next: 'c5_truth' },
        ],
      },
    },
  },
  c5_truth: {
    chapter: 5, objective: 'Eve dön ve Takeshi\'yle yüzleş.', talk: { takeshi: 'start' },
    nodes: {
      start: {
        text: (c) => {
          const ans = c.memory?.takeshi?.answer;
          return 'Takeshi seni bekliyormuş gibi avluda, elinde kırık bir kılıç kını.\n\n"Akira ile konuştun." Bu bir soru değil. "Evet. Senin gerçek baban Asagiri Hidemasa\'ydı. O gece ben Kageyama\'nın askeriydim. Köyü biz yaktık. Seni bir beşikte buldum... ve emre rağmen öldüremedim."' +
            (ans ? `\n\nSesi kırılıyor: "Yıllar önce bana '${ans}' demiştin. Şimdi ben sana soruyorum: ne yapacaksın?"` : '');
        },
        choices: [
          { id: 'forgive', text: '"Beni yaşattın. Bunu unutamam. Seni affediyorum."', fx: { t: { mercy: 2, honor: 1 }, set: { takeshi: 'forgiven' } },
            reply: 'Takeshi\'nin omuzları ilk kez çöküyor. Hayatın boyunca ağladığını hiç görmedin. Şimdi de görmüyorsun; yüzünü çeviriyor. "Bunu hak etmiyorum," diyor. "Ama alıyorum."', next: 'c6_crisis' },
          { id: 'revenge', text: 'Kılıcını çek: "Ailemin kanı senin ellerinde."', fx: { t: { ambition: 1, mercy: -2 }, set: { revenge: 1, takeshi: 'enemy' } },
            reply: 'Takeshi kılıcına uzanmıyor. "Hakkın var. Ama bugün değil—Aiko\'nun önünde değil." Kapıdan çıkarken Aiko\'nun ağlayışını duyuyorsun. İntikam yemini içinde kök salıyor.', next: 'c6_crisis' },
          { id: 'leave', text: 'Hiçbir şey söylemeden evi terk et.', fx: { t: { loyalty: -3 }, set: { takeshi: 'left' } },
            reply: 'Arkanda Aiko adını sesleniyor. Dönmüyorsun. O gece kale kışlasında, yabancıların arasında uyuyorsun.', next: 'c6_crisis' },
          { id: 'investigate', text: '"O gecenin bütün ayrıntılarını öğrenmek istiyorum."', fx: { t: { wisdom: 2 }, set: { investigating: 1 } },
            reply: 'Takeshi başını eğiyor. "Benim anlatacaklarım yalnızca bir yanı. Aiko\'ya sor—o gece eve ne getirdiğimi gördü. Akira\'ya sor—o da oradaydı. Sonra bana dön."', next: 'c5_investigate' },
        ],
      },
    },
  },
  c5_investigate: {
    chapter: 5,
    objective: (c) => `Gerçeğin parçalarını topla: Aiko ${F(c).truthAiko ? '✓' : '…'} · Akira ${F(c).truthAkira ? '✓' : '…'} · sonra Takeshi.`,
    targets: (c) => [!F(c).truthAiko && 'aiko', !F(c).truthAkira && 'akira', F(c).truthAiko && F(c).truthAkira && 'takeshi'].filter(Boolean),
    talk: { aiko: 'aiko', akira: 'akira', takeshi: 'takeshi' },
    nodes: {
      aiko: {
        text: (c) => F(c).truthAiko ? 'Aiko: "Gerisini Akira\'dan öğren. Sonra babanın yanına git."' :
          'Aiko pencere kenarında. "Sonunda sordun. Takeshi o gece eve kanlar içinde döndü; kucağında sen vardın. Lord Masanori bütün Asagiri soyunun yok edilmesini emretmişti—bebekler dahil. Takeshi seni saklamak için rütbesinden vazgeçti ve Masanori\'ye ömür boyu borçlandı. Her emrine bu yüzden itaat ediyor."',
        choices: [{ id: 'ok', text: 'Dinle.', fx: { set: { truthAiko: 1 } }, next: 'c5_investigate' }],
      },
      akira: {
        text: (c) => F(c).truthAkira ? 'Akira: "Ben söyleyeceğimi söyledim. Gerisi senin."' :
          '"O gece Asagiri\'nin son savunucusu bendim. Takeshi beni yakaladı ve kaçmama izin verdi. Efendimi—senin babanı—kurtaramadım. Hidemasa ölmeden önce Takeshi\'den tek bir şey istedi: \'Çocuğumu yaşat. Ona intikamı değil, hayatı öğret.\' Takeshi bunu sana hiç söylemedi; söylemeye hakkı olmadığını düşünüyordu."',
        choices: [{ id: 'ok', text: 'Dinle.', fx: { set: { truthAkira: 1 } }, fn: (c) => { if (!c.flags._akiraTruthCounted) { c.flags.akira = (c.flags.akira || 0) + 1; c.flags._akiraTruthCounted = 1; } }, next: 'c5_investigate' }],
      },
      takeshi: {
        text: (c) => (F(c).truthAiko && F(c).truthAkira)
          ? 'Takeshi seni bekliyor. "Artık her şeyi biliyorsun. Benim söyleyemediklerimi de." Kılıcını önüne, yere bırakıyor. "Karar senin."'
          : '"Önce diğerlerini dinle. Benim sesim, gerçeğin yalnızca bir parçası."',
        choices: [
          { id: 'forgive', text: 'Kılıcı ona geri ver: "Babamın son isteğini yerine getirdin. Seni affediyorum."', when: (c) => F(c).truthAiko && F(c).truthAkira,
            fx: { t: { mercy: 2, wisdom: 1, honor: 1 }, set: { takeshi: 'forgiven', fullTruth: 1 } },
            reply: 'Takeshi kılıcı iki eliyle alıyor ve önünde eğiliyor—bir babanın oğluna değil, bir insanın başka bir insana eğildiği gibi. Aiko kapıda, gözyaşları içinde gülümsüyor.', next: 'c6_crisis' },
          { id: 'revenge', text: '"Bunların hiçbiri ailemi geri getirmiyor." Kılıcını çek.', when: (c) => F(c).truthAiko && F(c).truthAkira,
            fx: { t: { mercy: -2, ambition: 1 }, set: { takeshi: 'enemy', fullTruth: 1, revenge: 2 } },
            reply: 'Takeshi kıpırdamıyor. Aiko aranıza giriyor. Kılıcını indirmek zorunda kalıyorsun—ama intikam bir kez çekildi mi, kınına kolay dönmez.', next: 'c6_crisis' },
          { id: 'leave', text: '"Seni affedemem. Ama sana kılıç da çekmeyeceğim." Git.', when: (c) => F(c).truthAiko && F(c).truthAkira,
            fx: { t: { wisdom: 1, loyalty: -2 }, set: { takeshi: 'left', fullTruth: 1 } },
            reply: 'Takeshi başını sallıyor. "Bu da bir cevap." Kapıdan çıkarken ne öfke ne huzur hissediyorsun; yalnızca ağır bir sessizlik.', next: 'c6_crisis' },
          { id: 'wait', text: 'Ayrıl.', when: (c) => !(F(c).truthAiko && F(c).truthAkira), reply: 'Takeshi başını sallıyor ve bekliyor.' },
        ],
      },
    },
  },

  // ───────────────────────────── BÖLÜM VI ─────────────────────────────
  c6_crisis: {
    chapter: 6, objective: 'Kale karışıyor. Lord Masanori seni çağırıyor.', talk: { masanori: 'start' },
    nodes: {
      start: {
        text: (c, ctx) => {
          const b = bond(c, 'ren');
          const ren = b >= 2 ? 'Ren avlunun öbür ucundan sana bakıyor; hangi yolu seçersen seç yanında olacağını söyleyen bir bakış.'
            : b <= -2 ? 'Ren\'in isyancıların arasında görüldüğünü duydun.' : 'Ren\'in nerede durduğunu bilmiyorsun.';
          const tk = { forgiven: 'Takeshi, Masanori\'nin arkasında; borcunu son kez ödemeye hazır.', enemy: 'Takeshi seninle göz göze gelmiyor.', left: 'Takeshi\'yi aylardır görmedin.' }[F(c).takeshi] || '';
          const fr = ctx.friends?.length ? `\n\nYanında güvendiğin insanlar var: ${ctx.friends.join(', ')}.` : '';
          return `Kale kaynıyor. Danışmanların bir kısmı Kurogane klanıyla anlaşıp Masanori'ye karşı ayaklandı. Lordun yüzünde ilk kez korku var.\n\n"Sen, Takeshi'nin evlatlığı. Bana sadık kalacak mısın?"\n\n${ren} ${tk}${fr}`;
        },
        choices: [
          { id: 'defend', text: 'Klanını savun.', fx: { t: { loyalty: 2 }, set: { c6: 'defend' } },
            reply: 'Masanori başını sallıyor. "Takeshi seni iyi yetiştirmiş." Surlara çıkıyorsun.', next: 'c6_ren' },
          { id: 'other', text: 'Kurogane klanına geç; başka bir efendiye hizmet et.', fx: { t: { ambition: 1, loyalty: -2 }, set: { c6: 'other' }, clan: 'Kurogane' },
            reply: 'O gece kaleden çıkıyorsun. Kurogane\'nin karargâhında seni soğuk ama ilgili gözler karşılıyor. Yeni bir efendi, yeni bir yemin.', next: 'c6_ren' },
          { id: 'ronin', text: 'Bütün bağlılıklarını bırak. Ronin ol.', fx: { t: { wisdom: 1, loyalty: -1 }, set: { c6: 'ronin' }, status: 'ronin', clan: null },
            reply: 'Klanın armasını kimonondan söküp Masanori\'nin önüne bırakıyorsun. Artık bir efendin yok. Koruman da yok. Ama ilk kez yalnızca kendi sesini duyuyorsun.', next: 'c6_ren' },
          { id: 'usurp', text: 'İsyancılarla gizlice anlaş—kaos, yükselmenin fırsatıdır.', when: (c) => c.traits.ambition >= 4,
            fx: { t: { ambition: 3, honor: -3 }, inc: { betrayal: 1 }, set: { c6: 'usurp' } },
            reply: 'Masanori\'ye sadakat yemini ederken, cebindeki mektup isyancılara kapıların nöbet saatlerini söylüyor. Kimse fark etmiyor. Henüz.', next: 'c6_ren' },
        ],
      },
    },
  },
  c6_ren: {
    chapter: 6, objective: 'Ren seni dojoda bekliyor.', talk: { ren: 'start' },
    nodes: {
      start: {
        text: (c) => {
          const b = bond(c, 'ren'), m = c.memory?.ren?.c1;
          if (b >= 2) return `Ren dojonun boş salonunda oturuyor. ${m === 'talk' ? '"Biliyor musun, çocukken bana neden böyle düşündüğümü sorduğun günü hiç unutmadım. Kimse sormamıştı."' : '"Uzun yol geldik, değil mi?"'} Kılıcını dizlerinin üstüne koyuyor. "Bu savaşta yanında olmamı ister misin?"`;
          if (b <= -2) return `Ren kılıcı kınından yarım çekili bekliyor. ${m === 'tattle' ? '"Çocukken beni babana şikâyet etmiştin. Hâlâ aynı korkak mısın?"' : m === 'fight' ? '"Dojonun tozunda başlayan şeyi bitirmenin zamanı geldi mi?"' : '"Senden hiçbir zaman hoşlanmadım. Bunu biliyorsun."'}`;
          return 'Ren dojonun kapısında. "Herkes bir taraf seçiyor. Sen hangisindesin?"';
        },
        choices: [
          { id: 'reconcile', text: '"Ren, aramızdaki her şeyi geride bırakalım. Bu savaş bizim savaşımız değil."', when: (c) => bond(c, 'ren') > -5,
            fn: (c) => {
              addBond(c, 'ren', 3); c.flags.renPeace = 1; delete c.flags.renEnemy;
              return bond(c, 'ren') >= 2 ? 'Ren elini uzatıyor. Tuttuğunda, çocukluğunuzdaki dojonun tozunu, teri ve rekabeti hissediyorsun. "Kardeşim," diyor. Sadece bu.'
                : 'Ren uzun süre sana bakıyor, sonra kılıcını kınına sokuyor. "Seni affettiğimi sanma. Ama sana karşı savaşmayacağım."';
            }, next: 'c6_hana' },
          { id: 'provoke', text: '"Senden hiçbir zaman korkmadım. Şimdi de korkmuyorum."',
            fn: (c) => { addBond(c, 'ren', -3); if (bond(c, 'ren') <= -3) c.flags.renEnemy = 1; return 'Ren\'in yüzü kararıyor. "O zaman bir sonraki karşılaşmamızda kılıçlarımız konuşur."'; }, next: 'c6_hana' },
          { id: 'ignore', text: 'Hiçbir şey söylemeden yanından geç.', fx: { bond: { ren: -1 } },
            fn: (c) => { if (bond(c, 'ren') <= -4) c.flags.renEnemy = 1; },
            reply: 'Arkandan bakışlarını hissediyorsun. Bazı sessizlikler, sözlerden daha yüksek sesle konuşur.', next: 'c6_hana' },
        ],
      },
    },
  },
  c6_hana: {
    chapter: 6, objective: 'Hana şifahanede yaralılarla uğraşıyor. Onu gör.', talk: { hana: 'start' },
    nodes: {
      start: {
        text: (c) => bond(c, 'hana') >= 2
          ? 'Hana\'nın elleri kan içinde, gözlerinin altı mor. Seni görünce bir an duruyor. "Yaşıyorsun." Sesi titriyor. "Her gece buraya getirdikleri yüzlere bakıyorum ve seninkini görmekten korkuyorum."'
          : 'Şifahane yaralılarla dolu. Hana başını kaldırmadan konuşuyor: "Yardım edeceksen gel, etmeyeceksen yolumdan çekil."',
        choices: [
          { id: 'love', text: '"Hana... bu savaş bittiğinde seninle gitmek istiyorum."', when: (c) => bond(c, 'hana') >= 2, fx: { set: { romance: 1 }, bond: { hana: 2 }, t: { mercy: 1 } },
            reply: 'Hana bir süre sana bakıyor; sonra kanlı elleriyle yüzünü tutuyor. "Söz verme. Sadece... yaşa. Gerisini sonra konuşuruz." Ama gözleri çoktan cevap verdi.', next: 'c7_yuki' },
          { id: 'help', text: 'Kılıcını bırak ve sabaha kadar yaralılara yardım et.', fx: { t: { mercy: 2 }, bond: { hana: 1 }, rep: 1 },
            reply: 'Sabaha kadar su taşıyor, bez kaynatıyor, ölenlerin gözlerini kapatıyorsun. Şafakta Hana yanına oturuyor ve başını omzuna yaslıyor. Konuşmuyorsunuz.', next: 'c7_yuki' },
          { id: 'farewell', text: '"Kendini koru, Hana." Vedalaş.', fx: { bond: { hana: 0 } },
            reply: 'Hana başını sallıyor. "Sen de." Kapıdan çıkarken arkandan seslendiğini duyar gibi oluyorsun; ama döndüğünde yeniden bir yaralının üstüne eğilmiş.', next: 'c7_yuki' },
        ],
      },
    },
  },

  // ───────────────────────────── BÖLÜM VII ─────────────────────────────
  c7_yuki: {
    chapter: 7, objective: 'Sonbaharın son günü. Pazar yerinde biri seni arıyor.', talk: { yuki: 'start' },
    nodes: {
      start: {
        text: (c) => ({
          helped: 'Bir yabancı yolunu kesiyor. Yüzünde tanıdık bir şey var. "Beni hatırlamazsın. Yıllar önce bu pazarda bana kaçmam için yol göstermiştin. Adım Yuki. Şimdi Kurogane\'nin izcisiyim—ve bu gece kaleye pusu kurulacağını biliyorum. Kuzey köprüsünü kullanma. Arka yolda adamlarım seni bekleyecek."',
          blame: 'Bir yabancı önünde eğiliyor. "Benim yerime yağmurda diz çöken çocuk... sendin. Adım Yuki. O gece kasabadan kaçtım ve hayatta kaldım—senin sayende. Bu gece kale düşecek. Arka yolda adamlarım seni bekleyecek. Bu sefer sıra bende."',
          reported: 'Bir yabancı karanlıktan çıkıyor; yüzünde eski bir yara izi. "Beni tanıdın mı? Muhafızlara teslim ettiğin çocuk. Üç yıl zindanda yattım. Şimdi Kurogane\'ye hizmet ediyorum. Bu gece kale düştüğünde, seni arayacağım."',
          ignored: 'Pazar yerinde zayıf bir genç dileniyor. Seni tanımıyor; sen de onu. Yıllar önce bir bağırış duyup arkana dönmediğin günü hatırlıyorsun. Belki de dönmeliydin.',
        }[F(c).child] || 'Pazar yerinde kimse seni beklemiyor.'),
        choices: [
          { id: 'go', text: 'Kaleye doğru yürü.',
            fn: (c) => { if (['helped', 'blame'].includes(F(c).child)) c.flags.helperYuki = 1; if (F(c).child === 'reported') c.flags.yukiEnemy = 1; },
            reply: 'Akçaağaç yaprakları ayaklarının altında hışırdıyor. Uzakta, kalenin üstünde duman yükseliyor.', next: 'c7_final' },
        ],
      },
    },
  },
  c7_final: {
    chapter: 7, objective: 'Sonbaharın son günü. Kaleye git; kaderin seni bekliyor.', talk: { masanori: 'start' },
    nodes: {
      start: {
        text: (c, ctx) => {
          const lines = ['Kale yanıyor. Kurogane bayrakları surların altında dalgalanıyor. Sonbaharın son yaprakları alevlerin içinde savruluyor.'];
          if (F(c).renPeace && bond(c, 'ren') >= 0) lines.push('Ren yanına geliyor: "Ne yaparsan yap, bu kez sırtını kollayacağım."');
          else if (F(c).renEnemy || bond(c, 'ren') <= -3) lines.push('Kalabalığın içinde Ren\'in kılıcının parıltısını görüyorsun. Seni arıyor.');
          if (F(c).takeshi === 'forgiven') lines.push(`Takeshi kapının önünde duruyor. "Git, {name}. Bu benim borcum, senin değil."`);
          if (F(c).helperYuki) lines.push('Duvarın gölgesinde Yuki\'nin adamları bekliyor.');
          if (F(c).yukiEnemy) lines.push('Kurogane saflarında yara izli bir yüz seçiyorsun: Yuki.');
          if (F(c).romance) lines.push('Şifahanenin penceresinde bir fener yanıyor. Hana seni bekliyor.');
          if (ctx.friends?.length) lines.push(`Kalabalığın içinde dostlarının yüzlerini görüyorsun: ${ctx.friends.join(', ')}.`);
          if (ctx.enemies?.length) lines.push(`Ve düşmanlarının: ${ctx.enemies.join(', ')}.`);
          lines.push('Masanori sana dönüyor. Gözlerinde, ilk kez, bir emir değil bir soru var.\n\n"Karar ver."');
          return lines.join('\n\n');
        },
        choices: [
          { id: 'loyal', text: 'Efendinin yanında son nefesine kadar savaş.', when: (c) => F(c).c6 !== 'ronin', final: true },
          { id: 'throne', text: 'Kaosu kullan: Masanori\'yi devir ve tahtı al.', when: (c) => c.traits.ambition >= 6 || F(c).c6 === 'usurp', final: true },
          { id: 'revenge', text: 'Bu gece ailemin intikamını alacağım—Masanori\'nin ve emrine uyan herkesin.', when: (c) => !!F(c).revenge, final: true },
          { id: 'hana', text: 'Hana\'yı al ve bu topraklardan sonsuza dek git.', when: (c) => !!F(c).romance, final: true },
          { id: 'path', text: 'Kılıcını kınına koy. Bu iktidar savaşından çekil ve kendi yolunu seç.', final: true },
          { id: 'alone', text: 'Her şeyi ve herkesi geride bırak. Yalnız git.', final: true },
        ],
      },
    },
  },
};

// Genpuku: samuray statüsü, klan, ödül ve kronik kaydı
function freeNext(c) { return (c.flags.freeTime || 0) >= 3 ? 'c2_thief' : 'c2_free'; }
export function add(c, t) { for (const [k, v] of Object.entries(t)) c.traits[k] = Math.max(-10, Math.min(25, (c.traits[k] || 0) + v)); }
export function addBond(c, npc, v) { c.memory[npc] = c.memory[npc] || {}; c.memory[npc].bond = (c.memory[npc].bond || 0) + v; }

// GENPUKU nesnesini sahne tanımlarından sonra doldur (spread, tanım sırasında boş nesneyle çalışmasın diye)
const GENPUKU_FX = { status: 'samurai', clan: 'Kageyama', item: { koban: 20 }, rep: 1, chron: { kind: 'genpuku', text: '{date}: {name}, Genpuku törenini tamamlayarak Kageyama klanının samurayı oldu.' } };
for (const ch of SCENES.c3_genpuku.nodes.start.choices) {
  ch.fx = { ...ch.fx, ...GENPUKU_FX, t: ch.fx.t, set: ch.fx.set };
}
