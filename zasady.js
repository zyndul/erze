// Zasady gry „Erze” (Ściek nr 16): serwer liczy wynik OD NOWA ze zdarzeń, których nie da się zmyślić bez ich zgłoszenia.
// JavaScript ~ES2015, bez DOM / Date / Math.random.
//
// Zdarzenia zgłaszane przez grę:
//   start_levelu {n}         – początek podejścia do levelu n (po porażce i continue – ponowny start tego samego levelu)
//   koniec_levelu {n,pkt}    – level ukończony (pkt od gry jest tylko porównywane)
//   porazka {n}              – skończyły się życia
//   continue {n}             – użyte continue (po porażce, najwyżej 3 na grę)
//   zycie_stracone {..}      – level 1–4: utrata życia
//   level 1: chmurka_trafiona
//   level 2: wrog {typ,ucieka}, ubity {typ,muga}, muga {n}, pudlo
//   level 3: butelka (życie +1, max 5)
//   level 4: przeszkoda {typ}, ominiete {typ}, zajac_koncowy
//   level 5: nuta_trafiona {dokl}, nuta_pudlo {typ: 'zla' | 'przeciek'}
// Punktacja (max 200 na level, 1000 razem; liczy się ostatnie podejście do levelu):
//   L1: 40 × życia | L2: 20 × życia + 100 × ubite/96 | L3: 40 × życia | L4: 20 × życia + 100 × ominięte/wszystkie | L5: 200 × trafione/56

function score(run) {
  var MIN_MS = { 1: 55000, 2: 25000, 3: 55000, 4: 55000, 5: 40000 };   // najkrótszy możliwy czas podejścia (z zapasem)
  var MAX_CONTINUE = 3, WROGOW = 96, NUT = 56;
  var punkty = [0, 0, 0, 0, 0], ukonczone = 0, uzyteContinue = 0, straconeRazem = 0;
  var poz = 0, ak = null, czekaNaContinue = false, flags = [];

  function wynik(ok, reason) {
    var suma = punkty.reduce(function (a, b) { return a + b; }, 0);
    return {
      score: ok ? suma : 0, ok: ok, reason: ok ? '' : reason, flags: flags,
      stats: { ukonczone_levele: ukonczone, uzyte_continue: uzyteContinue, zycia_stracone: straconeRazem, wygrana: ukonczone === 5 ? 1 : 0 }
    };
  }
  function szybko(lista, t, ile, okno) {   // czy w ostatnim oknie (ms) było więcej niż `ile` zdarzeń
    lista.push(t); while (lista.length && lista[0] < t - okno) lista.shift();
    return lista.length > ile;
  }
  function nowe(n, t) {
    return { n: n, t0: t, lives: 5, lost: 0, chm: 0, wrog: 0, uciek: 0, ubite: 0, odMugi: 0, pendMuga: 0, butle: 0, ostBut: -1e9, razem: 0, omin: 0, zajac: 0, traf: 0, przec: 0, tapy: [], przesz: [], hity: [] };
  }

  var ev = run.events || [];
  for (var i = 0; i < ev.length; i++) {
    var e = ev[i], d = e.data || {}, t = e.t, typ = e.type;

    if (typ === 'start_levelu') {
      if (ak) return wynik(false, 'Nowy level rozpoczęty przed końcem poprzedniego.');
      if (czekaNaContinue) return wynik(false, 'Level rozpoczęty po porażce bez continue.');
      if (d.n !== poz + 1) return wynik(false, 'Levele muszą iść po kolei.');
      ak = nowe(d.n, t); continue;
    }
    if (typ === 'continue') {
      if (!czekaNaContinue) return wynik(false, 'Continue bez porażki.');
      uzyteContinue++; if (uzyteContinue > MAX_CONTINUE) return wynik(false, 'Za dużo continue.');
      czekaNaContinue = false; continue;
    }
    if (typ === 'porazka') {
      if (!ak || ak.n !== d.n) return wynik(false, 'Porażka poza levelem.');
      if (ak.lives > 0) return wynik(false, 'Porażka mimo pozostałych żyć.');
      ak = null; czekaNaContinue = true; continue;
    }
    if (!ak) { flags.push('zdarzenie_poza_levelem:' + typ); continue; }
    var n = ak.n;

    if (typ === 'zycie_stracone') {
      if (n === 5) { flags.push('zycie_stracone_w_l5'); continue; }
      ak.lives--; ak.lost++; straconeRazem++;
      if (ak.lives < -0) { /* utrata ostatniego życia kończy podejście; nadmiar sprawdza porażka */ }
      continue;
    }

    // ---- level 1 ----
    if (typ === 'chmurka_trafiona' && n === 1) {
      ak.chm++;
      if (szybko(ak.hity, t, 4, 1000)) return wynik(false, 'Zbyt szybkie taranowanie chmurek.');
      if (ak.chm > 90) return wynik(false, 'Za dużo staranowanych chmurek.');
      continue;
    }
    // ---- level 2 ----
    if (n === 2) {
      if (typ === 'wrog') {
        ak.wrog++; if (d.ucieka) ak.uciek++;
        if (ak.wrog > WROGOW) return wynik(false, 'Za dużo owadów.');
        continue;
      }
      if (typ === 'ubity') {
        ak.ubite++;
        if (ak.ubite > ak.wrog) return wynik(false, 'Ubito więcej owadów, niż się pojawiło.');
        if (d.muga) ak.pendMuga++;
        else { ak.odMugi++; if (szybko(ak.tapy, t, 11, 1000)) return wynik(false, 'Zbyt szybkie stukanie.'); }
        continue;
      }
      if (typ === 'pudlo') { if (szybko(ak.tapy, t, 11, 1000)) return wynik(false, 'Zbyt szybkie stukanie.'); continue; }
      if (typ === 'muga') {
        if (ak.odMugi < 10) return wynik(false, 'MUGA bez naładowania.');
        if (d.n !== ak.pendMuga) flags.push('muga_liczba_nie_zgadza_sie');
        ak.odMugi = 0; ak.pendMuga = 0; continue;
      }
    }
    // ---- level 3 ----
    if (n === 3 && typ === 'butelka') {
      ak.butle++; if (t - ak.ostBut < 8000) return wynik(false, 'Butelki zbyt często.');
      if (ak.butle > 6) return wynik(false, 'Za dużo butelek.');
      ak.ostBut = t; ak.lives = Math.min(5, ak.lives + 1); continue;
    }
    // ---- level 4 ----
    if (n === 4) {
      if (typ === 'przeszkoda') {
        ak.razem++; if (szybko(ak.przesz, t, 4, 1000)) return wynik(false, 'Zbyt dużo przeszkód naraz.');
        if (ak.razem > 130) return wynik(false, 'Za dużo przeszkód.'); continue;
      }
      if (typ === 'ominiete') { ak.omin++; if (ak.omin > ak.razem) return wynik(false, 'Ominięto więcej przeszkód, niż się pojawiło.'); continue; }
      if (typ === 'zajac_koncowy') { ak.zajac++; if (ak.zajac > 1) return wynik(false, 'Finałowy zając dwa razy.'); continue; }
    }
    // ---- level 5 ----
    if (n === 5) {
      if (typ === 'nuta_trafiona') {
        ak.traf++; if (ak.traf > NUT) return wynik(false, 'Więcej trafień niż nut.');
        if (szybko(ak.tapy, t, 11, 1000)) return wynik(false, 'Zbyt szybkie stukanie.'); continue;
      }
      if (typ === 'nuta_pudlo') {
        ak.lives--; ak.lost++; straconeRazem++; if (d.typ === 'przeciek') ak.przec++;
        if (ak.traf + ak.przec > NUT) return wynik(false, 'Więcej nut niż w piosence.'); continue;
      }
    }

    if (typ === 'koniec_levelu') {
      if (d.n !== n) return wynik(false, 'Koniec innego levelu, niż rozpoczęty.');
      if (ak.lives <= 0) return wynik(false, 'Level ukończony bez żyć.');
      if (t - ak.t0 < MIN_MS[n]) return wynik(false, 'Level ukończony zbyt szybko.');
      var pkt = 0;
      if (n === 1) {
        if (ak.chm + ak.lost < 20) return wynik(false, 'Level 1 bez rozgrywki.');
        pkt = 40 * ak.lives;
      } else if (n === 2) {
        if (ak.wrog !== WROGOW) return wynik(false, 'Level 2 nieukończony (nie wszystkie owady).');
        if (ak.pendMuga !== 0) return wynik(false, 'MUGA bez potwierdzenia.');
        pkt = 20 * ak.lives + Math.round(100 * Math.min(1, ak.ubite / WROGOW));
      } else if (n === 3) {
        if (ak.lost === 0 && ak.butle === 0) flags.push('l3_bez_zdarzen');
        pkt = 40 * ak.lives;
      } else if (n === 4) {
        if (ak.zajac !== 1) return wynik(false, 'Brak finałowego zająca.');
        if (ak.razem < 30) return wynik(false, 'Level 4 bez rozgrywki.');
        pkt = 20 * ak.lives + Math.round(100 * Math.min(1, ak.omin / Math.max(1, ak.razem)));
      } else if (n === 5) {
        if (ak.traf + ak.przec !== NUT) return wynik(false, 'Level 5 nieukończony (nie wszystkie nuty).');
        pkt = Math.round(200 * ak.traf / NUT);
      }
      if (d.pkt !== pkt) flags.push('pkt_levelu_' + n + '_inne_niz_w_grze');
      punkty[n - 1] = pkt; poz = n; ukonczone++; ak = null; continue;
    }
    flags.push('nieznane_zdarzenie:' + typ);
  }

  var s = punkty.reduce(function (a, b) { return a + b; }, 0);
  if (s > 1000) return wynik(false, 'Wynik ponad maksimum.');
  if (run.clientScore !== s) flags.push('wynik_gry_inny_niz_policzony');
  return wynik(true, '');
}
