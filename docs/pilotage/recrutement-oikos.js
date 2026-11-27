/* ===================== Recrutement : démarcher des presta et des chefs de réseau (SQL 79) — 19/11/2026 =====================
   Pilote seulement : entrée Prospection du menu (Ma liste, Trouver des femmes de ménage, Historique) depuis le 27/11/2026. Comme les prospects clients, mais pour les intervenants.
   - une fiche par personne démarchée (presta ou chef de réseau) rangée par étape :
     À contacter › Contacté › Rendez-vous › Intéressé › Recruté (et Pas intéressé, replié) ;
   - prochaine relance (en rouge quand elle est passée), rendez-vous, d'où il vient, activités, statut ;
   - boutons Appeler / SMS / WhatsApp / Mail, et chaque échange noté dans l'historique (table recrues_echanges) ;
   - « Créer sa fiche presta » ou « Créer le chef » ouvre le formulaire habituel du pilote déjà rempli :
     une fois enregistré, la fiche passe en Recruté toute seule.
   Se sert de ce que le pilote a déjà : sb, q, toast, ico, contenu, fenetre, afficher, aide, numeroSms, nouveauPresta, ficheCheffe. */
(function () {
  "use strict";
  const E = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const IC = n => { try { return typeof ico === "function" ? ico(n) : ""; } catch (e) { return ""; } };
  const AIDE = t => { try { return typeof aide === "function" ? aide(t) : ""; } catch (e) { return ""; } };
  const auj = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
  const dansJours = n => { const d = new Date(Date.now() + n * 864e5); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
  const dateFr = d => d ? new Date(String(d).length === 10 ? d + "T12:00:00" : d).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" }) : "";
  const heureFr = d => { d = new Date(d); return d.toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" }) + " à " + d.getHours() + " h " + String(d.getMinutes()).padStart(2, "0"); };
  const local = d => { if (!d) return ""; d = new Date(d); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
  const nomR = r => ((r.prenom || "") + " " + (r.nom || "")).trim() || "?";
  const sansAccent = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const numSms = t => typeof numeroSms === "function" ? numeroSms(t) : String(t || "").replace(/[^\d+]/g, "");

  /* Rubrique Prospection du pilote (27/11/2026) : trois pages, chacune son onglet */
  const ONGLET_DE = { jour: "prospect-jour", liste: "recrutement", trouver: "prospect-trouver", histo: "prospect-histo" };
  const estProspection = () => Object.values(ONGLET_DE).includes(onglet);
  const aller = v => { if (typeof afficher === "function") return afficher(ONGLET_DE[v]); vue = v; page(); };
  /* « essai » (SQL 82, 27/11/2026) : le chef est créé dans le pilote, on attend qu'il passe son premier client */
  const ETAPES = [["a_contacter", "À contacter"], ["contacte", "Contacté"], ["rdv", "Rendez-vous"], ["interesse", "Intéressé"], ["essai", "Chef créé, 1er client à passer"], ["recrute", "Recruté"], ["pas_interesse", "Pas intéressé"]];
  const NOM_ETAPE = Object.fromEntries(ETAPES);
  const SUITE = { a_contacter: "contacte", contacte: "rdv", rdv: "interesse" };
  const SORTES = { presta: "Presta", chef: "Chef de réseau", apporteur: "Apporteur" };
  const FINIES = ["recrute", "pas_interesse"];
  const ACTIVITES = ["Ménage", "Jardinage", "Bricolage", "Cours", "Autre"];
  const SOURCES = ["Bouche à oreille", "Annuaire officiel", "Indeed", "Leboncoin", "Yoopies", "Facebook", "France Travail", "Site OIKOS", "Un presta d'OIKOS", "Un client", "Autre"];
  const STATUTS_J = ["Auto-entrepreneur", "Société", "En CESU (structure à créer)", "Auto-entreprise à créer", "Veut être salarié", "Pas encore connu"];
  const ECHANGES = { appel: "Appel", sms: "SMS", mail: "Mail", whatsapp: "WhatsApp", rdv: "Rendez-vous", livret: "Livret envoyé", note: "Note", etape: "Étape", reco: "Nom donné" };
  const ECH_ICO = { appel: "tel", sms: "bulle", mail: "mail", whatsapp: "portable", rdv: "agenda", livret: "doc", note: "stylo", etape: "drapeau", reco: "plus" };
  let filtre = "tout", cherche = "", voirPerdus = false, sqlManque = false, sql82 = true, vue = "liste", cacheParId = {};

  /* ===================== Protocole de prospection (SQL 82, 27/11/2026) =====================
     Protocole - prospection des chefs de réseau.md. Le bon chef ne se montre pas : on se le fait désigner
     par des « apporteurs » (clients, presta, gardiens…). « Ma journée » dit qui appeler, dans quel ordre et quoi dire. */
  const QUESTIONS = [
    ["refuses", "A-t-elle refusé des clients cette année (2 ou plus) ?"],
    ["passes", "Les a-t-elle passés à une collègue ?"],
    ["collegues", "A-t-elle 2 collègues de confiance ou plus à appeler demain ?"],
    ["moins", "Aimerait-elle faire moins d'heures dans quelques années ?"]];
  const score = r => r && r.qualif ? QUESTIONS.filter(([k]) => r.qualif[k] === true).length : null;
  const qualifiee = r => (score(r) ?? 0) >= 3;
  const quiRecommande = (r, parId) => r.recommande_par && parId && parId[r.recommande_par] ? nomR(parId[r.recommande_par]) : r.recommande_par_texte || "";

  /* Les textes à dire. [prénom], [nom], [apporteur], [source] se remplissent tout seuls. Modifiables ici. */
  const TEXTES = {
    reco_client: { titre: "Demander un nom (client)", texte: "Je voulais vous demander un petit service. Je cherche des femmes de ménage expérimentées, celles qui sont tellement demandées qu'elles refusent des clients. Vous en connaissez une, vous ou quelqu'un de votre entourage ?\n\nSi oui : super. Vous pouvez lui donner mon numéro, ou lui demander si je peux l'appeler de votre part ?", note: "Toujours son accord avant de l'appeler." },
    reco_presta: { titre: "Demander un nom (presta, par message)", texte: "Bonjour [prénom], petite question : vous connaissez des collègues qui sont pleines et qui refusent des clients ? J'ai quelque chose à leur proposer qui peut les intéresser. Si oui, demandez-leur si je peux les appeler, ou donnez-leur mon numéro. Merci !", sms: true },
    designee: { titre: "Premier appel (elle vous a été recommandée)", texte: "Bonjour madame [nom], je suis Benjamin, d'OIKOS à Marseille. C'est [apporteur] qui m'a parlé de vous, elle m'a dit que vous étiez très demandée. Je vous dérange deux minutes ?\n\nJe vous appelle parce que je cherche justement des personnes comme vous, qui refusent des clients faute de temps. Ça vous arrive ?\n\n→ Poser les 4 questions dans la conversation, sans interrogatoire.\n\nSi elle est pleine : aujourd'hui ces clients-là sont perdus pour vous. Avec nous, vous les passez à des collègues de confiance, on s'occupe des devis, des contrats et des factures, et vous touchez une part sur chaque heure. Vos clients CESU, vous les gardez, on n'y touche pas. On peut se voir un quart d'heure pour que je vous explique ?" },
    froid: { titre: "Premier appel (sans recommandation)", texte: "Bonjour, je suis Benjamin, d'OIKOS à Marseille. J'ai trouvé vos coordonnées sur [source]. Je cherche des intervenantes en ménage pour des clients réguliers, est-ce que vous auriez des heures de libre ? Si vous ne souhaitez plus être contactée, dites-le-moi simplement." },
    proposer_rdv: { titre: "Proposer le rendez-vous", texte: "Bonjour madame [nom], c'est Benjamin d'OIKOS. Suite à notre échange, je vous propose qu'on se voie un quart d'heure pour que je vous montre comment ça marche, avec un exemple chiffré. Quel jour vous arrange ?" },
    rdv: { titre: "Le rendez-vous", texte: "1. Rappeler ce qu'elle a dit (les clients qu'elle a refusés).\n2. Montrer le livret du chef (page exemple : 3 intervenants à 20 h par semaine).\n3. Ce que ça lui demande : des appels et des messages, pas d'heures chez les clients.\n4. Proposer l'essai : « Le prochain client que vous refusez, passez-le-moi. On voit ensemble si ça vous plaît. »\n5. Noter la date et la suite." },
    relance: { titre: "Relance", texte: "Bonjour madame [nom], c'est Benjamin d'OIKOS. Je reviens vers vous comme convenu. Vous avez eu le temps d'y réfléchir ?" },
    essai: { titre: "Aider le chef à passer son premier client", texte: "Bonjour madame [nom], c'est Benjamin d'OIKOS. Je voulais savoir comment ça se passe. Vous avez eu un client à me passer ? Si vous en refusez un cette semaine, donnez-lui mon numéro, ou appelez-moi et je m'occupe de tout." }
  };
  const OBJECTIONS = [
    ["Je n'ai pas le temps.", "Justement, vous ne faites pas d'heures en plus. Vous passez des clients que vous refusez déjà, on fait tout le reste."],
    ["Je ne veux pas perdre mes clients CESU.", "Vous les gardez, on n'y touche jamais. C'est écrit dans le contrat."],
    ["Je ne connais rien à l'administratif.", "C'est nous qui faisons tout, même la création de votre statut si vous voulez. Gratuit."],
    ["Ça rapporte combien ?", "Une part sur chaque heure que font vos collègues. Je vous montre un exemple avec des vrais chiffres."],
    ["Je vais réfléchir.", "Bien sûr. Je vous rappelle tel jour ? (relance dans 7 jours)"]];
  const remplir = (t, r, parId) => String(t || "").replace(/\[prénom\]/g, (r && r.prenom) || "").replace(/\[nom\]/g, (r && (r.nom || r.prenom)) || "")
    .replace(/\[apporteur\]/g, quiRecommande(r || {}, parId) || "une personne qui vous connaît").replace(/\[source\]/g, (r && r.source) || "l'annuaire des entreprises");
  const texteHtml = (cle, r, parId, ouvert) => {
    const t = TEXTES[cle]; if (!t) return "";
    const corps = remplir(t.texte, r, parId);
    return `<details class="rj-texte" ${ouvert ? "open" : ""}><summary>${IC("bulle")} Quoi dire : ${E(t.titre)}</summary>
      <p>${E(corps).replace(/\n/g, "<br>")}</p>${t.note ? `<p class="muted small">${E(t.note)}</p>` : ""}
      ${cle === "designee" || cle === "froid" || cle === "relance" || cle === "proposer_rdv" ? `<details class="rj-obj"><summary>Si elle dit…</summary>${OBJECTIONS.map(([a, b]) => `<p><b>« ${E(a)} »</b><br>${E(b)}</p>`).join("")}</details>` : ""}</details>`;
  };
  /* Réglages de « Ma journée » : à fixer par Benjamin (chiffres provisoires, modifiables en bas de la page) */
  const CLE_JOUR = "oikos-rc-journee";
  const regJour = Object.assign({ actions: 10, apporteurs: 2 }, (() => { try { return JSON.parse(localStorage.getItem(CLE_JOUR)) || {}; } catch (e) { return {}; } })());
  /* Relance calculée selon ce qui s'est passé à l'appel */
  const RESULTATS = [
    ["repondu", "A répondu", 7], ["sans_reponse", "Pas de réponse", null], ["rappeler", "Rappeler le…", 0],
    ["reflechit", "Réfléchit", 7], ["pas_maintenant", "Pas maintenant", 90], ["rdv", "Rendez-vous pris", 0], ["apres_rdv", "Rendez-vous fait, intéressée", 3]];

  function styles() {
    if (document.getElementById("rc-styles")) return;
    const s = document.createElement("style"); s.id = "rc-styles";
    s.textContent = `
.rc-barre{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:10px 0}
.rc-barre input[type=search]{flex:1 1 220px;min-width:0;padding:8px 10px;border-radius:10px;border:1px solid var(--line,#ccc);font:inherit;background:var(--bg,#fff);color:inherit}
.rc-chiffres{display:flex;gap:18px;flex-wrap:wrap;margin:6px 0 2px}.rc-chiffres b{font-size:18px;display:block}.rc-chiffres span{font-size:12px;color:var(--muted,#666)}
.rc-groupe{margin:18px 0 6px;display:flex;gap:8px;align-items:baseline;flex-wrap:wrap}.rc-groupe h3{margin:0;font-size:16px}
.rc-liste{display:grid;gap:6px}
.rc-ligne{display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:9px 12px;border:1px solid var(--line,#ddd);border-radius:12px;background:var(--surface,var(--carte,#fff))}
.rc-ligne.rc-retard{border-color:var(--delai-ink,#8E2F1C)}
.rc-nom{flex:1 1 240px;min-width:0;text-align:left;background:none;border:0;padding:0;font:inherit;color:inherit;cursor:pointer}
.rc-nom b{display:block}.rc-m{font-size:12px;color:var(--muted,#666)}
.rc-tag{display:inline-block;font-size:11px;font-weight:600;border-radius:999px;padding:2px 8px;background:var(--accent-soft,#E7E8DA);color:var(--accent,#525A44);white-space:nowrap}
.rc-tag.chef{background:var(--warn-soft,#F4E9CC);color:var(--warn,#8A5A0E)}
.rc-tag.non{background:var(--delai,#FBE3DE);color:var(--delai-ink,#8E2F1C)}.rc-tag.ok{background:var(--paie,#DFF0DC);color:var(--paie-ink,#2C6B29)}
.rc-act{display:flex;gap:4px;flex-wrap:wrap}
.rc-act .btn,.rc-act a.btn{padding:6px 9px}
.rc-form{display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));align-items:start}
.rc-form label{display:grid;gap:4px;font-size:14px;align-content:start}
.rc-form input,.rc-form select,.rc-form textarea{width:100%;box-sizing:border-box;font:inherit;padding:9px 10px;border-radius:10px;border:1px solid var(--line,#ccc);background:var(--bg,#fff);color:inherit}
.rc-cases{display:flex;gap:10px;flex-wrap:wrap}.rc-cases label{display:flex;gap:6px;align-items:center}
.rc-histo{display:grid;gap:6px;margin:6px 0 0;padding:0;list-style:none;max-height:34vh;overflow:auto}
.rc-histo li{padding:7px 10px;border-left:3px solid var(--accent-soft,#E7E8DA);font-size:14px}
.rc-histo li .ico{width:14px;height:14px;vertical-align:-2px}
.rc-ajout{display:grid;gap:8px;padding:10px;border:1px solid var(--line,#ddd);border-radius:12px;margin-top:10px}
.rc-ajout .rc-sortes{display:flex;gap:6px;flex-wrap:wrap}
.rc-ajout textarea{width:100%;box-sizing:border-box;font:inherit;padding:8px 10px;border-radius:10px;border:1px solid var(--line,#ccc);background:var(--bg,#fff);color:inherit;min-height:56px}
.rc-pas{display:flex;gap:4px;flex-wrap:wrap;margin:8px 0}.rc-pas .chip{font-size:13px}
.rt-liste{display:grid;gap:8px}
.rt-carte{display:flex;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap;padding:12px 14px;border:1px solid var(--line,#ddd);border-radius:14px;background:var(--surface,var(--carte,#fff))}
.rt-qui{display:grid;gap:2px;min-width:0}.rt-qui b{font-size:16px}
.rt-choix{display:flex;gap:8px}.rt-choix .btn{padding:9px 16px}
.rh-jour{margin:18px 0 6px;font-size:15px}
.rh-ligne{display:flex;gap:12px;align-items:baseline;flex-wrap:wrap;padding:8px 12px;border-left:3px solid var(--accent-soft,#E7E8DA);margin-bottom:4px}
.rh-heure{font-size:13px;color:var(--muted,#666);min-width:52px}.rh-type{font-size:13px;font-weight:600;min-width:130px}.rh-type .ico{width:14px;height:14px;vertical-align:-2px}
.rh-qui{flex:1 1 260px;min-width:0}
.rj-liste{display:grid;gap:10px;margin-top:10px}
.rj-carte{display:grid;gap:8px;padding:12px 14px;border:1px solid var(--line,#ddd);border-radius:14px;background:var(--surface,var(--carte,#fff))}
.rj-carte.rj-urgent{border-color:var(--delai-ink,#8E2F1C)}
.rj-tete{display:flex;gap:10px;align-items:center;flex-wrap:wrap}.rj-num{font-weight:700;font-size:15px;min-width:22px;color:var(--muted,#666)}
.rj-tete .rc-nom{flex:1 1 220px}.rj-pourquoi{font-size:13px;color:var(--muted,#666)}
.rj-texte{border-left:3px solid var(--accent-soft,#E7E8DA);padding:2px 0 2px 10px}.rj-texte summary,.rj-obj summary{cursor:pointer;font-weight:600;font-size:14px}
.rj-texte p{margin:6px 0;font-size:14px;line-height:1.45}.rj-obj{margin-top:4px}
.rj-res{display:flex;gap:6px;flex-wrap:wrap}.rj-res .chip{font-size:13px}
.rj-q{display:grid;gap:6px;padding:10px;border:1px solid var(--line,#ddd);border-radius:12px}
.rj-q div{display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap;font-size:14px}.rj-q div span{display:flex;gap:8px}
.rj-avis{font-size:14px;font-weight:600;margin:2px 0 0}
.rj-bilan{width:100%;border-collapse:collapse;font-size:14px;margin-top:8px}.rj-bilan th,.rj-bilan td{padding:6px 8px;border-bottom:1px solid var(--line,#ddd);text-align:right}.rj-bilan th:first-child,.rj-bilan td:first-child{text-align:left}`;
    document.head.appendChild(s);
  }

  /* ---------- Les données ---------- */
  async function charger() {
    const r = await sb.from("recrues").select("*").order("relance_le", { ascending: true, nullsFirst: false }).order("cree_le", { ascending: false });
    if (r.error) { if (/recrues|relation|schema cache|does not exist/i.test(r.error.message || "") || r.error.code === "42P01" || r.error.code === "PGRST205") { sqlManque = true; return null; } throw r.error; }
    sqlManque = false;
    const t = await sb.from("recrues").select("qualif,recommande_par,sans_reponse").limit(1);
    sql82 = !t.error;
    cacheParId = Object.fromEntries((r.data || []).map(x => [x.id, x]));
    return r.data || [];
  }
  const MANQUE82 = `<div class="card" style="border-color:var(--warn,#8A5A0E)"><p style="margin:0">Pour « Ma journée », les apporteurs et les 4 questions, lance d'abord <b>base\\82 - protocole de prospection.sql</b> dans Supabase › SQL Editor (réponse attendue : prospection_prete = 9), puis actualise la page.</p></div>`;
  const estCesu = r => /cesu/i.test(r.statut_juridique || "");
  const lienNumero = r => "https://www.google.com/search?q=" + encodeURIComponent([nomR(r), r.ville, "ménage"].filter(Boolean).join(" "));
  const enRetard = r => !["recrute", "pas_interesse"].includes(r.etape) && r.relance_le && r.relance_le <= auj();
  const telLien = t => String(t || "").replace(/[^\d+]/g, "");
  const waLien = t => { const n = numSms(t); return n ? "https://wa.me/" + n.replace(/^\+/, "") : ""; };

  /* ---------- La page ---------- */
  async function page() {
    styles();
    if (vue === "trouver") return pageTrouver();
    if (vue === "histo") return pageHisto();
    if (vue === "jour") return pageJournee();
    const liste = await charger();
    const parId = liste ? Object.fromEntries(liste.map(r => [r.id, r])) : {};
    if (liste === null) return contenu(`<h1>Recrutement</h1><div class="card"><p>La base n'est pas encore prête pour le recrutement.</p>
      <p class="muted">Lance d'abord le fichier <b>base\\79 - recrutement des presta et chefs.sql</b> dans Supabase › SQL Editor (réponse attendue : recrutement_pret = 6), puis actualise la page.</p></div>`);
    const garde = r => (filtre === "tout" ? r.sorte !== "apporteur" : filtre === "relance" ? enRetard(r) : filtre === "cesu" ? estCesu(r) : r.sorte === filtre)
      && (!cherche || sansAccent([nomR(r), r.ville, r.source, r.telephone, r.email, (r.activites || []).join(" "), r.statut_juridique, r.note].join(" ")).includes(sansAccent(cherche)));
    const l = liste.filter(garde);
    const nbRelance = liste.filter(enRetard).length;
    const debutMois = auj().slice(0, 8) + "01";
    const enCours = liste.filter(r => !["recrute", "pas_interesse"].includes(r.etape) && r.sorte !== "apporteur");
    const recrutesMois = liste.filter(r => r.etape === "recrute" && r.recrute_le && r.recrute_le >= debutMois).length;
    const ligne = r => {
      const tel = telLien(r.telephone), wa = waLien(r.telephone), retard = enRetard(r);
      const reco = quiRecommande(r, parId), sc = score(r);
      const infos = [(r.activites || []).join(", "), r.ville, reco ? "recommandée par " + reco : r.source ? "via " + r.source : "", r.statut_juridique, sc !== null ? sc + "/4 aux questions" : ""].filter(Boolean).map(E).join(" · ");
      const quand = r.etape === "rdv" && r.rdv_le ? `<span class="rc-tag">${IC("agenda")} rendez-vous ${E(heureFr(r.rdv_le))}</span>`
        : r.relance_le && !["recrute", "pas_interesse"].includes(r.etape) ? `<span class="rc-tag ${retard ? "non" : ""}">${retard ? "à relancer depuis le " : "relance le "}${E(dateFr(r.relance_le))}</span>` : "";
      const suite = SUITE[r.etape];
      return `<div class="rc-ligne ${retard ? "rc-retard" : ""}">
        <button class="rc-nom" type="button" data-fiche="${r.id}"><b>${E(nomR(r))} <span class="rc-tag ${r.sorte === "chef" ? "chef" : ""}">${SORTES[r.sorte] || ""}</span>${qualifiee(r) && r.sorte !== "apporteur" ? ` <span class="rc-tag ok">profil chef</span>` : ""}</b><span class="rc-m">${infos || "&nbsp;"}${r.dernier_contact ? " · dernier contact le " + E(dateFr(r.dernier_contact)) : ""}</span></button>
        ${quand}${r.etape === "recrute" && r.profil_cree ? `<span class="rc-tag ok">${E(r.profil_cree)}</span>` : ""}
        <span class="rc-act">${tel ? `<a class="btn flat" href="tel:${E(tel)}" data-trace="appel" data-id="${r.id}" title="Appeler ${E(r.telephone)}">${IC("tel")}</a>` : ""}${numSms(r.telephone) ? `<a class="btn flat" href="sms:${E(numSms(r.telephone))}" data-trace="sms" data-id="${r.id}" title="SMS">${IC("bulle")}</a>` : ""}${wa ? `<a class="btn flat" href="${E(wa)}" target="_blank" rel="noopener" data-trace="whatsapp" data-id="${r.id}" title="WhatsApp">${IC("portable")}</a>` : ""}${r.email ? `<a class="btn flat" href="mailto:${E(r.email)}" data-trace="mail" data-id="${r.id}" title="Mail à ${E(r.email)}">${IC("mail")}</a>` : ""}
        ${!r.telephone && !r.email && !["recrute", "pas_interesse"].includes(r.etape) ? `<a class="btn" href="${E(lienNumero(r))}" target="_blank" rel="noopener" title="Chercher son numéro sur Google, puis l'écrire dans sa fiche">${IC("loupe")} Trouver son numéro</a>` : ""}
        ${suite && r.sorte !== "apporteur" ? `<button class="btn" type="button" data-suite="${r.id}" title="Passer à l'étape suivante">${NOM_ETAPE[suite]} ›</button>` : ""}
        ${r.etape === "interesse" && r.sorte !== "apporteur" ? `<button class="btn primary" type="button" data-recruter="${r.id}">${r.sorte === "chef" ? "Créer le chef" : "Créer sa fiche presta"}</button>` : ""}
        ${r.etape === "essai" ? `<button class="btn primary" type="button" data-actif="${r.id}" title="Il a passé son premier client : il devient chef actif">1er client passé ›</button>` : ""}</span></div>`;
    };
    const groupes = filtre === "apporteur" ? `<div class="rc-groupe"><h3>Apporteurs</h3><span class="muted small">${l.length}</span></div>
        <p class="muted small" style="margin:0 0 6px">Ceux qui connaissent des femmes de ménage : on leur demande un nom, pas plus d'une fois tous les 6 mois.</p>
        <div class="rc-liste">${l.length ? l.map(ligne).join("") : `<p class="muted small" style="margin:0">Personne. « Ma journée » vous propose des clients et des presta à solliciter.</p>`}</div>`
      : ETAPES.filter(([k]) => k !== "pas_interesse" || voirPerdus).map(([k, t]) => {
      const g = l.filter(r => r.etape === k);
      if (!g.length && (k === "recrute" || k === "pas_interesse" || k === "essai")) return "";
      return `<div class="rc-groupe"><h3>${t}</h3><span class="muted small">${g.length}</span></div>
        <div class="rc-liste">${g.length ? g.map(ligne).join("") : `<p class="muted small" style="margin:0">Personne.</p>`}</div>`;
    }).join("");
    const z = contenu(`<div class="row" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px"><h1 style="margin:0">Ma liste</h1>
        <span style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn" id="rc-trouver">${IC("loupe")} Trouver des femmes de ménage</button><button class="btn" id="rc-csv">${IC("doc")} Exporter</button><button class="btn primary" id="rc-ajout">${IC("plus")} Nouveau prospect</button></span></div>
      <p class="muted small" style="margin:4px 0 0">Les femmes de ménage, presta et chefs de réseau que tu démarches. Tout ce qui a été fait avec eux est dans Historique. ${AIDE("Une fiche par personne. Note chaque appel ou message avec sa prochaine relance : les relances passées remontent en rouge. Quand il est d'accord, « Créer sa fiche presta » ou « Créer le chef » ouvre le formulaire habituel déjà rempli, et la fiche passe en Recruté.")}</p>
      <div class="rc-chiffres"><div><b>${enCours.length}</b><span>en cours</span></div><div><b style="${nbRelance ? "color:var(--delai-ink,#8E2F1C)" : ""}">${nbRelance}</b><span>à relancer</span></div><div><b>${liste.filter(r => r.etape === "rdv").length}</b><span>rendez-vous</span></div><div><b>${recrutesMois}</b><span>recrutés ce mois</span></div></div>
      <div class="rc-barre"><input type="search" id="rc-cherche" placeholder="Nom, ville, activité, source…" value="${E(cherche)}">
        ${[["tout", "Tous"], ["presta", "Presta"], ["chef", "Chefs de réseau"], ...(sql82 ? [["apporteur", "Apporteurs" + (liste.some(r => r.sorte === "apporteur") ? " (" + liste.filter(r => r.sorte === "apporteur").length + ")" : "")]] : []), ["cesu", "En CESU" + (liste.some(estCesu) ? " (" + liste.filter(estCesu).length + ")" : "")], ["relance", "À relancer" + (nbRelance ? " (" + nbRelance + ")" : "")]].map(([k, t]) => `<button class="chip" data-filtre="${k}" aria-pressed="${filtre === k}">${t}</button>`).join("")}</div>
      ${liste.length ? groupes : `<div class="card"><p style="margin:0">Personne pour l'instant. Clique sur <b>Trouver des femmes de ménage</b> pour aller chercher des femmes de ménage dans l'annuaire officiel, ou sur <b>Nouveau prospect</b> pour noter quelqu'un toi-même.</p></div>`}
      ${liste.some(r => r.etape === "pas_interesse") ? `<p style="margin-top:16px"><button class="btn flat" id="rc-perdus">${voirPerdus ? "Cacher" : "Voir"} les « pas intéressé »${voirPerdus ? "" : " (" + liste.filter(r => r.etape === "pas_interesse").length + ")"}</button></p>` : ""}`);
    const c = z.querySelector("#rc-cherche");
    c.oninput = () => { cherche = c.value; const pos = c.selectionStart; page().then(() => { const n = document.getElementById("rc-cherche"); if (n) { n.focus(); n.setSelectionRange(pos, pos); } }); };
    z.querySelector("#rc-ajout").onclick = () => filtre === "cesu" ? fiche(null, null, PRE.cesu) : filtre === "chef" ? fiche(null) : choisirSorte();
    z.querySelector("#rc-trouver").onclick = () => aller("trouver");
    z.querySelector("#rc-csv").onclick = () => exporter(liste);
    const perdus = z.querySelector("#rc-perdus"); if (perdus) perdus.onclick = () => { voirPerdus = !voirPerdus; page(); };
    z.onclick = async e => {
      const f = e.target.closest("[data-filtre]"); if (f) { filtre = f.dataset.filtre; return page(); }
      const b = e.target.closest("[data-fiche]"); if (b) return fiche(liste.find(r => r.id === b.dataset.fiche));
      const s = e.target.closest("[data-suite]"); if (s) { const r = liste.find(x => x.id === s.dataset.suite); return changerEtape(r, SUITE[r.etape]); }
      const rc = e.target.closest("[data-recruter]"); if (rc) return recruter(liste.find(r => r.id === rc.dataset.recruter));
      const ac = e.target.closest("[data-actif]"); if (ac) return changerEtape(liste.find(r => r.id === ac.dataset.actif), "recrute", "premier client passé, chef actif");
      const t = e.target.closest("[data-trace]"); if (t) { const r = liste.find(x => x.id === t.dataset.id); setTimeout(() => noterApres(r, t.dataset.trace), 400); }
    };
  }

  /* Nouveau prospect : une seule question d'abord, puis la fiche déjà orientée */
  const PRE = { compte: { statut_juridique: "Auto-entrepreneur", activites: ["Ménage"] }, cesu: { statut_juridique: "En CESU (structure à créer)", activites: ["Ménage"] }, chef: { sorte: "chef" }, apporteur: { sorte: "apporteur", relance_le: null } };
  function choisirSorte() {
    fenetre(`<h2 style="margin:0 0 12px">Qui veux-tu ajouter ?</h2>
      <div style="display:grid;gap:8px">
        <button class="btn primary" type="button" data-pre="compte" style="padding:12px;text-align:left"><b>Une femme de ménage à son compte</b><br><span class="small">auto-entrepreneuse ou société</span></button>
        <button class="btn primary" type="button" data-pre="cesu" style="padding:12px;text-align:left"><b>Une femme de ménage en CESU</b><br><span class="small">payée par ses clients, à pousser vers sa structure</span></button>
        <button class="btn" type="button" data-pre="chef" style="padding:12px;text-align:left"><b>Un chef de réseau</b><br><span class="small">une femme de ménage pleine, qui refuse des clients</span></button>
        ${sql82 ? `<button class="btn" type="button" data-pre="apporteur" style="padding:12px;text-align:left"><b>Un apporteur</b><br><span class="small">quelqu'un qui connaît des femmes de ménage : gardien, association, ancienne collègue…</span></button>` : ""}
        <button class="btn flat" type="button" data-pre="" style="padding:10px;text-align:left">Autre</button></div>`, (el, fermer) => {
      el.querySelectorAll("[data-pre]").forEach(b => b.onclick = () => { fermer(); fiche(null, null, PRE[b.dataset.pre] || null); });
    });
  }

  /* Après un clic sur Appeler / SMS / WhatsApp / Mail : on propose de noter ce qui s'est dit et la prochaine relance */
  function noterApres(r, sorte) { if (r) fiche(r, sorte); }

  async function changerEtape(r, etape, texte) {
    const maj = { etape }, avant = r.etape;
    if (etape === "contacte" && !r.relance_le) maj.relance_le = dansJours(7);
    if (["recrute", "pas_interesse"].includes(etape)) maj.relance_le = null;
    const { error } = await sb.from("recrues").update(maj).eq("id", r.id);
    if (error) return toast("Ça n'a pas marché : " + error.message);
    await sb.from("recrues_echanges").insert({ recrue_id: r.id, sorte: "etape", texte: (NOM_ETAPE[avant] || avant) + " → " + NOM_ETAPE[etape] + (texte ? " : " + texte : "") });
    toast(nomR(r) + " : " + NOM_ETAPE[etape]);
    if (typeof onglet === "undefined" || estProspection()) page();
  }

  /* ---------- La fiche ---------- */
  async function fiche(r, sorteEchange, pre) {
    const neuf = !r, v = r || Object.assign({ sorte: filtre === "chef" ? "chef" : "presta", etape: "a_contacter", activites: [], relance_le: auj() }, pre || {});
    const echanges = neuf ? [] : await q(sb.from("recrues_echanges").select("*").eq("recrue_id", r.id).order("le", { ascending: false }));
    const tel = telLien(v.telephone), wa = waLien(v.telephone);
    const opts = (l, val) => `<option value="">—</option>` + [...new Set([...l, ...(val && !l.includes(val) ? [val] : [])])].map(x => `<option ${x === val ? "selected" : ""}>${E(x)}</option>`).join("");
    fenetre(`<h2 style="margin:0">${neuf ? "Nouveau prospect" : E(nomR(v))} ${neuf ? "" : `<span class="rc-tag ${v.sorte === "chef" ? "chef" : ""}">${SORTES[v.sorte]}</span>`}</h2>
      ${neuf ? "" : `<div class="rc-pas" role="group" aria-label="Étape">${ETAPES.map(([k, t]) => `<button type="button" class="chip" data-etape="${k}" aria-pressed="${v.etape === k}">${t}</button>`).join("")}</div>
        <div class="rc-act" style="margin-bottom:6px">${tel ? `<a class="btn" href="tel:${E(tel)}">${IC("tel")} Appeler</a>` : ""}${numSms(v.telephone) ? `<a class="btn" href="sms:${E(numSms(v.telephone))}">${IC("bulle")} SMS</a>` : ""}${wa ? `<a class="btn" href="${E(wa)}" target="_blank" rel="noopener">${IC("portable")} WhatsApp</a>` : ""}${v.email ? `<a class="btn" href="mailto:${E(v.email)}">${IC("mail")} Mail</a>` : ""}
          ${v.etape !== "recrute" ? `<button class="btn primary" type="button" id="rc-recruter">${v.sorte === "chef" ? "Créer le chef" : "Créer sa fiche presta"}</button>` : ""}</div>`}
      ${neuf || !sql82 ? "" : `<div style="margin:6px 0">${reco82(v) ? `<p class="muted small" style="margin:0 0 6px">Recommandée par <b>${E(reco82(v))}</b></p>` : ""}${texteHtml(cleTexte(v), v, cacheParId, true)}</div>`}
      ${neuf ? "" : `<div class="rc-ajout"><b>Noter un échange</b>
        <div class="rc-sortes">${["appel", "sms", "whatsapp", "mail", "rdv", "livret", "note"].map(k => `<label class="chk" style="margin:0"><input type="radio" name="rc-es" value="${k}" ${k === (sorteEchange || "appel") ? "checked" : ""}>${ECHANGES[k]}</label>`).join("")}</div>
        ${sql82 ? `<div><span class="muted small">Ce qui s'est passé (la relance se calcule toute seule)</span><div class="rj-res">${RESULTATS.filter(([k]) => v.sorte !== "apporteur" || ["repondu", "sans_reponse", "rappeler", "pas_maintenant"].includes(k)).map(([k, t]) => `<label class="chip" style="cursor:pointer"><input type="radio" name="rc-res" value="${k}" style="margin:0 4px 0 0">${t}${k === "sans_reponse" && v.sans_reponse ? " (" + (v.sans_reponse + 1) + "e fois)" : ""}</label>`).join("")}</div></div>` : ""}
        ${sql82 && v.sorte !== "apporteur" && !FINIES.includes(v.etape) && v.etape !== "essai" ? `<details class="rj-q" ${v.qualif ? "" : "open"}><summary style="cursor:pointer;font-weight:600">Les 4 questions ${score(v) !== null ? "(" + score(v) + "/4)" : ""}</summary>
          ${QUESTIONS.map(([k, t]) => `<div>${E(t)}<span>${[["oui", "Oui"], ["non", "Non"]].map(([x, l]) => `<label class="chk" style="margin:0"><input type="radio" name="q-${k}" value="${x}" ${v.qualif && v.qualif[k] === (x === "oui") ? "checked" : ""}>${l}</label>`).join("")}</span></div>`).join("")}
          <p class="rj-avis" id="rc-avis"></p></details>` : ""}
        <textarea id="rc-et" maxlength="2000" placeholder="Ce qui s'est dit : intéressé ? disponibilités, secteur, questions…"></textarea>
        <div class="rc-form"><label>Prochaine relance<input type="date" id="rc-er" value="${E(v.relance_le && v.relance_le > auj() ? v.relance_le : dansJours(7))}"></label>
          <label id="rc-erdv-l" ${(sorteEchange || "appel") === "rdv" ? "" : "hidden"}>Rendez-vous le<input type="datetime-local" id="rc-erdv" value="${E(local(v.rdv_le))}"></label></div>
        <div class="row"><button class="btn primary" type="button" id="rc-eok">Noter</button><label class="chk" style="margin:0"><input type="checkbox" id="rc-esans">Pas de relance</label></div></div>
        ${sql82 ? `<p style="margin:8px 0 0"><button class="btn" type="button" id="rc-nom-donne">${IC("plus")} ${v.sorte === "apporteur" ? "Elle m'a donné un nom" : "Elle m'a parlé d'une collègue"}</button></p>` : ""}
        ${echanges.length ? `<h3 style="margin:14px 0 0">Historique</h3><ul class="rc-histo">${echanges.map(x => `<li>${IC(ECH_ICO[x.sorte] || "stylo")} <b>${ECHANGES[x.sorte] || E(x.sorte)}</b> <span class="muted small">· ${E(heureFr(x.le))}</span>${x.texte ? `<br>${E(x.texte)}` : ""}</li>`).join("")}</ul>` : ""}`}
      <details ${neuf ? "open" : ""} style="margin-top:12px"><summary style="cursor:pointer;font-weight:600">${neuf ? "Ses informations" : "Modifier ses informations"}</summary>
      <form id="rc-f" style="margin-top:10px;display:grid;gap:10px">
        ${neuf ? `<label class="f">Coller une annonce <span class="muted small">(facultatif)</span><textarea id="rc-annonce" rows="3" placeholder="Colle ici le texte d'une annonce (Leboncoin, Yoopies, Facebook…) : le portable, le mail, le prénom et la source sont repris tout seuls."></textarea></label>` : ""}
        <div class="rc-form">
          <label>Prénom<input name="prenom" maxlength="60" autocomplete="off" value="${E(v.prenom || "")}"></label>
          <label>Nom<input name="nom" maxlength="60" autocomplete="off" value="${E(v.nom || "")}"></label>
          <label>On le démarche comme<select name="sorte">${Object.entries(SORTES).filter(([k]) => k !== "apporteur" || sql82 || v.sorte === k).map(([k, t]) => `<option value="${k}" ${k === v.sorte ? "selected" : ""}>${t}</option>`).join("")}</select></label>
          <label>Portable<input name="telephone" type="tel" maxlength="30" autocomplete="off" placeholder="06 12 34 56 78" value="${E(v.telephone || "")}"></label>
          <label>E-mail<input name="email" type="email" maxlength="200" autocomplete="off" autocapitalize="none" spellcheck="false" value="${E(v.email || "")}"></label>
          <label>Ville ou secteur<input name="ville" maxlength="120" autocomplete="off" value="${E(v.ville || "")}"></label>
          <label>Trouvé par<select name="source">${opts(SOURCES, v.source)}</select></label>
          ${sql82 ? `<label>Recommandée par <span class="muted small">(nom, si elle n'est pas dans la liste)</span><input name="recommande_par_texte" maxlength="120" autocomplete="off" value="${E(v.recommande_par_texte || "")}" placeholder="${E(v.recommande_par && cacheParId[v.recommande_par] ? nomR(cacheParId[v.recommande_par]) + " (déjà relié)" : "Mme Durand, cliente")}"></label>` : ""}
          <label>Statut<select name="statut_juridique">${opts(STATUTS_J, v.statut_juridique)}</select></label>
          <label>SIRET (s'il en a un)<input name="siret" inputmode="numeric" maxlength="20" autocomplete="off" value="${E(v.siret || "")}"></label>
          ${neuf ? `<label>Première relance<input type="date" name="relance_le" value="${E(v.relance_le || "")}"></label>` : `<label>Prochaine relance<input type="date" name="relance_le" value="${E(v.relance_le || "")}"></label>`}
        </div>
        <div><span class="muted small">Activités</span><div class="rc-cases">${ACTIVITES.map(a => `<label class="chk" style="margin:0"><input type="checkbox" name="act" value="${a}" ${(v.activites || []).includes(a) ? "checked" : ""}>${a}</label>`).join("")}</div></div>
        <label class="f">Note<textarea name="note" maxlength="4000" rows="3" placeholder="Expérience, voiture, disponibilités, qui l'a recommandé…">${E(v.note || "")}</textarea></label>
        <p class="err" id="rc-err"></p>
        <div class="row"><button class="btn primary" type="submit">${neuf ? "Ajouter" : "Enregistrer"}</button>${neuf ? "" : `<button class="btn flat" type="button" id="rc-suppr">${IC("corbeille")} Supprimer</button>`}<button class="btn flat" type="button" data-fermer>Fermer</button></div>
      </form></details>`, (el, fermer) => {
      const f = el.querySelector("#rc-f"), err = el.querySelector("#rc-err");
      f.onsubmit = async ev => {
        ev.preventDefault();
        const net = s => s.trim().replace(/\s+/g, " ");
        const d = { prenom: net(f.prenom.value) || null, nom: net(f.nom.value) || null, sorte: f.sorte.value, telephone: net(f.telephone.value) || null, email: f.email.value.trim().toLowerCase() || null,
          ville: net(f.ville.value) || null, source: f.source.value || null, statut_juridique: f.statut_juridique.value || null, siret: f.siret.value.replace(/\s/g, "") || null,
          relance_le: f.relance_le.value || null, activites: [...f.querySelectorAll("[name=act]:checked")].map(x => x.value), note: f.note.value.trim() || null };
        if (f.recommande_par_texte) d.recommande_par_texte = net(f.recommande_par_texte.value) || null;
        if (neuf && v.client_id) d.client_id = v.client_id;
        if (neuf && v.presta_id) d.presta_id = v.presta_id;
        if (!d.prenom && !d.nom) { err.textContent = "Il faut au moins un prénom ou un nom."; return; }
        if (d.telephone && !numSms(d.telephone)) { err.textContent = "Numéro non reconnu : écris-le comme 06 12 34 56 78."; return; }
        if (neuf) {
          const autres = await q(sb.from("recrues").select("id,prenom,nom,telephone"));
          const meme = autres.find(x => sansAccent(nomR(x)) === sansAccent(nomR(d)) || (d.telephone && x.telephone && numSms(x.telephone) === numSms(d.telephone)));
          if (meme && !confirm(`${nomR(meme)} est déjà dans le recrutement. L'ajouter quand même ?`)) return;
        }
        const r2 = neuf ? await sb.from("recrues").insert(d).select().single() : await sb.from("recrues").update(d).eq("id", r.id).select().single();
        if (r2.error) { err.textContent = r2.error.message; return; }
        toast(neuf ? "Ajouté au recrutement" : "Enregistré"); fermer(); page();
        if (neuf) fiche(r2.data);
      };
      const ann = el.querySelector("#rc-annonce");
      if (ann) ann.oninput = () => lireAnnonce(ann.value, f);
      if (neuf) return;
      el.querySelectorAll("[name=rc-es]").forEach(x => x.onchange = () => { el.querySelector("#rc-erdv-l").hidden = el.querySelector("[name=rc-es]:checked").value !== "rdv"; });
      /* Résultat de l'appel → relance calculée (Protocole, section 4) */
      el.querySelectorAll("[name=rc-res]").forEach(x => x.onchange = () => {
        const k = x.value, er = el.querySelector("#rc-er");
        el.querySelectorAll("[name=rc-res]").forEach(y => y.closest(".chip").setAttribute("aria-pressed", y.checked));
        const jours = k === "sans_reponse" ? ((r.sans_reponse || 0) === 0 ? 2 : 5) : (RESULTATS.find(y => y[0] === k) || [])[2];
        if (jours) er.value = dansJours(jours);
        if (k === "rappeler") { er.value = ""; er.focus(); }
        /* Un apporteur qui a répondu ne se relance pas : « Ma journée » le reproposera dans 6 mois */
        if (k === "repondu" && r.sorte === "apporteur") { er.value = ""; el.querySelector("#rc-esans").checked = true; return; }
        if (k === "rdv") { const rr = el.querySelector("[name=rc-es][value=rdv]"); rr.checked = true; el.querySelector("#rc-erdv-l").hidden = false; er.value = ""; el.querySelector("#rc-esans").checked = true; }
        el.querySelector("#rc-esans").checked = k === "rdv";
      });
      const lireQualif = () => {
        const q = {}; let un = false;
        QUESTIONS.forEach(([k]) => { const c = el.querySelector(`[name=q-${k}]:checked`); if (c) { q[k] = c.value === "oui"; un = true; } });
        return un ? Object.assign({}, r.qualif || {}, q, { le: auj() }) : null;
      };
      const avis = () => { const a = el.querySelector("#rc-avis"); if (!a) return; const q = lireQualif(); if (!q) { a.textContent = ""; return; }
        const s = score({ qualif: q }); a.textContent = s >= 3 ? "Profil chef : proposer un rendez-vous." : s === 2 ? "À creuser : rappeler dans un mois." : "Plutôt intervenante.";
        a.style.color = s >= 3 ? "var(--paie-ink,#2C6B29)" : s === 2 ? "var(--warn,#8A5A0E)" : "var(--muted,#666)"; };
      el.querySelectorAll("[name^=q-]").forEach(x => x.onchange = avis); avis();
      el.querySelector("#rc-eok").onclick = async () => {
        const sorte = el.querySelector("[name=rc-es]:checked").value, texte = el.querySelector("#rc-et").value.trim();
        const res = (el.querySelector("[name=rc-res]:checked") || {}).value || "";
        const relance = el.querySelector("#rc-esans").checked ? null : el.querySelector("#rc-er").value || null, rdv = el.querySelector("#rc-erdv").value;
        if (sorte === "rdv" && !rdv) return toast("Choisis la date du rendez-vous");
        if (sorte === "note" && !texte && !lireQualif()) return toast("Écris la note");
        if (res === "rappeler" && !relance) return toast("Choisis la date à laquelle rappeler");
        const libRes = res ? (RESULTATS.find(y => y[0] === res) || [])[1] : "";
        const q = sql82 ? lireQualif() : null;
        const corps = [(sorte === "rdv" ? "Rendez-vous le " + heureFr(rdv) : ""), libRes && res !== "rdv" ? libRes + "." : "", q ? "Questions : " + score({ qualif: q }) + "/4." : "", texte].filter(Boolean).join(" ");
        const { error } = await sb.from("recrues_echanges").insert({ recrue_id: r.id, sorte, texte: corps || null });
        if (error) return toast("Ça n'a pas marché : " + error.message);
        const maj = { relance_le: relance };
        if (sorte === "rdv") { maj.rdv_le = new Date(rdv).toISOString(); if (["a_contacter", "contacte"].includes(r.etape)) maj.etape = "rdv"; }
        else if (r.etape === "a_contacter" && sorte !== "note") maj.etape = "contacte";
        if (res === "apres_rdv" && ["contacte", "rdv"].includes(r.etape)) maj.etape = "interesse";
        if (sql82) {
          maj.sans_reponse = res === "sans_reponse" ? (r.sans_reponse || 0) + 1 : res ? 0 : (r.sans_reponse || 0);
          if (q) maj.qualif = q;
          if (q && score({ qualif: q }) === 2 && !el.querySelector("#rc-esans").checked && (!relance || relance < dansJours(30)) && !res) maj.relance_le = dansJours(30);
        }
        await sb.from("recrues").update(maj).eq("id", r.id);
        toast("Noté" + (maj.relance_le ? ", relance le " + dateFr(maj.relance_le) : ""));
        fermer();
        const r2 = Object.assign({}, r, maj);
        if (sql82 && maj.sans_reponse >= 3 && confirm(`${nomR(r)} n'a pas répondu ${maj.sans_reponse} fois de suite. La passer en « Pas intéressé » ?`)) return changerEtape(r2, "pas_interesse", "pas de réponse " + maj.sans_reponse + " fois");
        if (q && r.sorte === "chef" && score({ qualif: q }) <= 1 && confirm(`${nomR(r)} : ${score({ qualif: q })}/4. Elle n'est pas pleine : plutôt une intervenante. La passer en Presta ?`)) await basculer(r2, "presta");
        else if (q && r.sorte === "presta" && score({ qualif: q }) >= 3 && confirm(`${nomR(r)} : ${score({ qualif: q })}/4. C'est un profil de chef de réseau. La passer en Chef ?`)) await basculer(r2, "chef");
        page();
      };
      const nd = el.querySelector("#rc-nom-donne"); if (nd) nd.onclick = () => { fermer(); nomDonne(r); };
      el.querySelectorAll("[data-etape]").forEach(b => b.onclick = async () => {
        const e2 = b.dataset.etape; if (e2 === r.etape) return;
        if (e2 === "recrute") { fermer(); return recruter(r); }
        let pourquoi = "";
        if (e2 === "pas_interesse") { pourquoi = prompt("Pourquoi ? (facultatif, pour t'en souvenir)", ""); if (pourquoi === null) return; }
        fermer(); await changerEtape(r, e2, pourquoi.trim());
      });
      const rec = el.querySelector("#rc-recruter"); if (rec) rec.onclick = () => { fermer(); recruter(r); };
      el.querySelector("#rc-suppr").onclick = async () => {
        if (!confirm(`Supprimer ${nomR(r)} et tout son historique du recrutement ? (Rien d'autre n'est touché.) Pour le garder en mémoire, choisis plutôt « Pas intéressé ».`)) return;
        const { error } = await sb.from("recrues").delete().eq("id", r.id);
        if (error) return toast("Ça n'a pas marché : " + error.message);
        toast("Supprimé du recrutement"); fermer(); page();
      };
    });
  }

  /* ===================== Protocole : aides (SQL 82, 27/11/2026) ===================== */
  const reco82 = r => quiRecommande(r, cacheParId);
  const cleTexte = r => r.sorte === "apporteur" ? (r.presta_id ? "reco_presta" : "reco_client")
    : r.etape === "essai" ? "essai" : r.etape === "rdv" ? "rdv"
    : r.etape === "a_contacter" ? (r.recommande_par || r.recommande_par_texte ? "designee" : "froid")
    : qualifiee(r) && r.etape !== "interesse" ? "proposer_rdv" : "relance";
  const jourLocal = d => { d = new Date(d); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };

  async function basculer(r, sorte) {
    const { error } = await sb.from("recrues").update({ sorte }).eq("id", r.id);
    if (error) return toast("Ça n'a pas marché : " + error.message);
    await sb.from("recrues_echanges").insert({ recrue_id: r.id, sorte: "etape", texte: "Démarchée comme " + SORTES[sorte] + " (au lieu de " + SORTES[r.sorte] + ")" });
    toast(nomR(r) + " : " + SORTES[sorte]);
  }

  /* « Elle m'a donné un nom » : l'apporteur (ou une femme de ménage qui renvoie vers une copine) désigne quelqu'un.
     On crée la fiche de la personne désignée, reliée à celui qui l'a recommandée, à appeler dans les 48 h. */
  function nomDonne(r) {
    fenetre(`<h2 style="margin:0 0 6px">Qui ${E(nomR(r))} vous a-t-elle donné ?</h2>
      <p class="muted small" style="margin:0 0 10px">La fiche sera reliée à ${E(nomR(r))} : au premier appel, vous direz « c'est ${E(nomR(r))} qui m'a parlé de vous ».</p>
      <form id="rc-nd" class="rc-form">
        <label>Prénom<input name="prenom" maxlength="60" autocomplete="off"></label>
        <label>Nom<input name="nom" maxlength="60" autocomplete="off"></label>
        <label>Portable<input name="telephone" type="tel" maxlength="30" autocomplete="off" placeholder="06 12 34 56 78"></label>
        <label>Ville ou secteur<input name="ville" maxlength="120" autocomplete="off"></label>
        <label>Elle est plutôt<select name="sorte"><option value="chef">pleine, elle refuse des clients (chef)</option><option value="presta">elle cherche des heures (presta)</option></select></label>
        <label>Ce qu'elle en a dit<input name="note" maxlength="300" autocomplete="off" placeholder="très demandée, 15 ans de métier…"></label>
        <label class="chk" style="grid-column:1/-1;margin:0"><input type="checkbox" name="accord">Elle est d'accord pour que je l'appelle (ou elle va m'appeler)</label>
        <p class="err" id="rc-nd-err" style="grid-column:1/-1"></p>
        <div class="row" style="grid-column:1/-1"><button class="btn primary" type="submit">Ajouter à ma liste</button><button class="btn flat" type="button" data-fermer>Annuler</button></div></form>`, (el, fermer) => {
      const f = el.querySelector("#rc-nd"), err = el.querySelector("#rc-nd-err");
      f.onsubmit = async ev => {
        ev.preventDefault();
        const net = s => s.trim().replace(/\s+/g, " ");
        const d = { prenom: net(f.prenom.value) || null, nom: net(f.nom.value) || null, telephone: net(f.telephone.value) || null, ville: net(f.ville.value) || null,
          sorte: f.sorte.value, etape: "a_contacter", activites: ["Ménage"], recommande_par: r.id, relance_le: auj(),
          source: r.sorte === "apporteur" ? (r.client_id ? "Un client" : r.presta_id ? "Un presta d'OIKOS" : "Bouche à oreille") : "Bouche à oreille",
          note: ["Recommandée par " + nomR(r) + " le " + new Date().toLocaleDateString("fr-FR") + ".", net(f.note.value)].filter(Boolean).join(" ") };
        if (!d.prenom && !d.nom) { err.textContent = "Il faut au moins un prénom ou un nom."; return; }
        if (d.telephone && !numSms(d.telephone)) { err.textContent = "Numéro non reconnu : écris-le comme 06 12 34 56 78."; return; }
        if (!f.accord.checked) { err.textContent = "Demandez d'abord son accord (ou laissez-lui votre numéro) : on n'appelle pas quelqu'un sans qu'il le sache."; return; }
        const r2 = await sb.from("recrues").insert(d).select().single();
        if (r2.error) { err.textContent = r2.error.message; return; }
        await sb.from("recrues_echanges").insert({ recrue_id: r.id, sorte: "reco", texte: "A donné le nom de " + nomR(d) });
        if (r.etape === "a_contacter") await sb.from("recrues").update({ etape: "contacte" }).eq("id", r.id);
        toast(nomR(d) + " est dans votre liste : à appeler dans les 48 h");
        fermer(); page();
      };
    });
  }

  /* ===================== Ma journée : qui appeler, dans quel ordre, quoi dire =====================
     Ordre (Protocole, section 4) : 1 rendez-vous du jour, 2 recommandée depuis moins de 48 h, 3 relance passée,
     4 qualifiée sans rendez-vous, 5 chef en essai sans nouvelles depuis 15 jours, 6 apporteurs à solliciter
     (clients actifs et presta, pas plus d'une fois tous les 6 mois), 7 pas encore appelée. */
  let jourVoirTout = false;
  async function pageJournee() {
    styles();
    const liste = await charger();
    if (liste === null) return contenu(`<h1>Ma journée</h1><div class="card"><p>La base n'est pas encore prête : lance d'abord le SQL 79, puis le SQL 82.</p></div>`);
    if (!sql82) return contenu(`<h1>Ma journée</h1>${MANQUE82}`);
    const parId = cacheParId, today = auj(), maintenant = Date.now();
    let clients = [], prestas = [];
    try { clients = await q(sb.from("clients").select("id,nom,telephone,etat").eq("etat", "actif")); } catch (e) { clients = []; }
    try { prestas = await q(sb.from("profils").select("id,prenom,nom,telephone,role,actif").eq("role", "intervenante").eq("actif", true)); } catch (e) { prestas = []; }
    let faits = 0;
    try { faits = (await q(sb.from("recrues_echanges").select("id,sorte").gte("le", new Date(today + "T00:00:00").toISOString()))).filter(x => !["note", "etape"].includes(x.sorte)).length; } catch (e) { faits = 0; }
    const actions = [];
    for (const r of liste) {
      if (FINIES.includes(r.etape)) continue;
      const reco = r.recommande_par || r.recommande_par_texte;
      let a = null;
      if (r.rdv_le && jourLocal(r.rdv_le) === today) { const h = new Date(r.rdv_le); a = { p: 1, cle: "rdv", pourquoi: "Rendez-vous aujourd'hui à " + h.getHours() + " h " + String(h.getMinutes()).padStart(2, "0"), urgent: true }; }
      else if (r.etape === "a_contacter" && reco && maintenant - new Date(r.cree_le).getTime() < 48 * 3600e3) a = { p: 2, cle: "designee", pourquoi: "Recommandée par " + quiRecommande(r, parId) + " il y a moins de 48 h : à appeler tout de suite", urgent: true };
      else if (r.relance_le && r.relance_le <= today) a = { p: 3, cle: cleTexte(r), pourquoi: (r.relance_le < today ? "Relance prévue le " + dateFr(r.relance_le) : "Relance prévue aujourd'hui") + (r.sans_reponse ? " · " + r.sans_reponse + " appel" + (r.sans_reponse > 1 ? "s" : "") + " sans réponse" : ""), urgent: r.relance_le < today };
      else if (qualifiee(r) && ["contacte", "interesse"].includes(r.etape) && !(r.rdv_le && new Date(r.rdv_le).getTime() > maintenant)) a = { p: 4, cle: "proposer_rdv", pourquoi: score(r) + "/4 aux questions : proposer le rendez-vous" };
      else if (r.etape === "essai" && maintenant - new Date(r.dernier_contact || r.modifie_le || r.cree_le).getTime() > 15 * 864e5) a = { p: 5, cle: "essai", pourquoi: "Chef créé, toujours pas de premier client : l'aider" };
      else if (r.etape === "a_contacter" && !r.relance_le && r.sorte !== "apporteur") a = { p: 7, cle: cleTexte(r), pourquoi: "Pas encore appelée" + (r.source ? " · trouvée via " + r.source : "") };
      if (a) actions.push(Object.assign(a, { r }));
    }
    /* Apporteurs à solliciter : clients actifs et presta avec un numéro, pas sollicités depuis 6 mois */
    const apports = liste.filter(r => r.sorte === "apporteur"), il6mois = new Date(maintenant - 182 * 864e5).toISOString();
    const dansActions = new Set(actions.map(a => a.r.id));
    const candidats = [...prestas.filter(p => numSms(p.telephone)).map(p => ({ type: "presta", id: p.id, prenom: p.prenom, nom: p.nom, telephone: p.telephone })),
      ...clients.filter(c => numSms(c.telephone)).map(c => ({ type: "client", id: c.id, prenom: "", nom: c.nom, telephone: c.telephone }))];
    const aSolliciter = [];
    for (const c of candidats) {
      const f = apports.find(r => (c.type === "client" ? r.client_id : r.presta_id) === c.id || (r.telephone && numSms(r.telephone) === numSms(c.telephone)));
      if (f) { if (dansActions.has(f.id) || FINIES.includes(f.etape) || (f.dernier_contact && f.dernier_contact > il6mois) || (f.relance_le && f.relance_le > today)) continue;
        aSolliciter.push({ p: 6, cle: cleTexte(f), pourquoi: "Lui redemander un nom (dernière fois : " + (f.dernier_contact ? dateFr(f.dernier_contact) : "jamais") + ")", r: f }); }
      else aSolliciter.push({ p: 6, cle: c.type === "presta" ? "reco_presta" : "reco_client", pourquoi: (c.type === "presta" ? "Presta d'OIKOS" : "Client d'OIKOS") + " : lui demander si elle connaît une femme de ménage pleine", nouveau: c,
        r: { id: "n-" + c.id, prenom: c.prenom, nom: c.nom, telephone: c.telephone, sorte: "apporteur", presta_id: c.type === "presta" ? c.id : null, client_id: c.type === "client" ? c.id : null } });
    }
    actions.push(...aSolliciter.slice(0, Math.max(0, regJour.apporteurs)));
    actions.sort((a, b) => a.p - b.p || String(a.r.relance_le || "").localeCompare(String(b.r.relance_le || "")) || String(a.r.cree_le || "").localeCompare(String(b.r.cree_le || "")));
    const montre = jourVoirTout ? actions : actions.slice(0, Math.max(1, regJour.actions));
    const reste = actions.length - montre.length;
    const carte = (a, i) => {
      const r = a.r, tel = telLien(r.telephone), num = numSms(r.telephone), wa = waLien(r.telephone);
      const t = TEXTES[a.cle], corps = t ? remplir(t.texte, r, parId) : "";
      const smsCorps = t && t.sms ? "?body=" + encodeURIComponent(corps) : "";
      const waCorps = t && t.sms ? "?text=" + encodeURIComponent(corps) : "";
      return `<div class="rj-carte ${a.urgent ? "rj-urgent" : ""}">
        <div class="rj-tete"><span class="rj-num">${i + 1}</span>
          <button class="rc-nom" type="button" ${a.nouveau ? `data-jnouveau="${E(r.id)}"` : `data-fiche="${E(r.id)}"`}><b>${E(nomR(r))} <span class="rc-tag ${r.sorte === "chef" ? "chef" : ""}">${a.nouveau ? (a.nouveau.type === "presta" ? "Presta d'OIKOS" : "Client") : SORTES[r.sorte] || ""}</span></b><span class="rj-pourquoi">${E(a.pourquoi)}</span></button>
          <span class="rc-act">${tel ? `<a class="btn" href="tel:${E(tel)}" data-jtrace="${E(r.id)}">${IC("tel")} Appeler</a>` : ""}${num ? `<a class="btn flat" href="sms:${E(num)}${E(smsCorps)}" data-jtrace="${E(r.id)}" data-jsorte="sms" title="SMS${t && t.sms ? " déjà écrit" : ""}">${IC("bulle")}</a>` : ""}${wa ? `<a class="btn flat" href="${E(wa + waCorps)}" target="_blank" rel="noopener" data-jtrace="${E(r.id)}" data-jsorte="whatsapp" title="WhatsApp${t && t.sms ? " déjà écrit" : ""}">${IC("portable")}</a>` : ""}${!tel && !num ? `<a class="btn" href="${E(lienNumero(r))}" target="_blank" rel="noopener">${IC("loupe")} Trouver son numéro</a>` : ""}
            <button class="btn primary" type="button" data-jnoter="${E(r.id)}">Noter le résultat</button></span></div>
        ${texteHtml(a.cle, r, parId, i === 0)}</div>`;
    };
    const parCle = Object.fromEntries(actions.map(a => [a.r.id, a]));
    const z = contenu(`<h1 style="margin:0">Ma journée</h1>
      <p style="font-size:17px;margin:6px 0 2px">${actions.length ? `<b>${montre.length}</b> chose${montre.length > 1 ? "s" : ""} à faire aujourd'hui, dans l'ordre.` : "Rien à faire aujourd'hui."}</p>
      <p class="muted" style="margin:0 0 4px">Fait aujourd'hui : ${faits} contact${faits > 1 ? "s" : ""}. Ouvrez « Quoi dire » avant d'appeler, puis notez le résultat : la relance se calcule toute seule. ${AIDE("L'ordre : les rendez-vous du jour, les personnes recommandées depuis moins de 48 h (une recommandation refroidit vite), les relances, les profils de chef sans rendez-vous, les chefs qui n'ont pas encore passé de client, puis quelques clients et presta à qui demander un nom (pas plus d'une fois tous les 6 mois). Le bon chef ne publie pas d'annonce : il faut se le faire désigner.")}</p>
      <div class="rj-liste">${montre.map(carte).join("") || `<div class="card"><p style="margin:0">Tout est fait. Pour en avoir plus : ajoutez quelqu'un dans <b>Ma liste</b>, ou augmentez le nombre d'apporteurs proposés en bas de la page.</p></div>`}</div>
      ${reste > 0 ? `<p><button class="btn" id="rj-tout">Voir les ${reste} autres</button></p>` : jourVoirTout && actions.length > regJour.actions ? `<p><button class="btn flat" id="rj-tout">N'en montrer que ${regJour.actions}</button></p>` : ""}
      <details style="margin-top:22px"><summary class="muted" style="cursor:pointer">Réglages de Ma journée ›</summary>
        <div class="card" style="margin-top:8px"><div class="rc-form">
          <label>Choses à faire par jour<input id="rj-n" type="number" min="1" max="60" value="${regJour.actions}"></label>
          <label>Clients et presta à qui demander un nom, par jour<input id="rj-a" type="number" min="0" max="20" value="${regJour.apporteurs}"></label></div>
          <p class="muted small" style="margin:8px 0 0">Chiffres provisoires, à fixer selon votre rythme. Retenus sur ce navigateur.</p>
          <p style="margin:8px 0 0"><button class="btn primary" id="rj-ok">Enregistrer</button></p></div></details>`);
    const ouvrir = async id => {
      const a = parCle[id]; if (!a) return;
      if (!a.nouveau) return fiche(a.r, "appel");
      /* Première sollicitation d'un client ou d'un presta : on lui crée sa fiche d'apporteur */
      const c = a.nouveau;
      const r2 = await sb.from("recrues").insert({ prenom: c.prenom || null, nom: c.nom || null, telephone: c.telephone || null, sorte: "apporteur", etape: "a_contacter",
        source: c.type === "presta" ? "Un presta d'OIKOS" : "Un client", client_id: c.type === "client" ? c.id : null, presta_id: c.type === "presta" ? c.id : null, relance_le: null }).select().single();
      if (r2.error) return toast("Ça n'a pas marché : " + r2.error.message);
      cacheParId[r2.data.id] = r2.data;
      fiche(r2.data, "appel");
    };
    z.onclick = e => {
      const f = e.target.closest("[data-fiche]"); if (f && cacheParId[f.dataset.fiche]) return fiche(cacheParId[f.dataset.fiche]);
      const n = e.target.closest("[data-jnoter],[data-jnouveau]"); if (n) return ouvrir(n.dataset.jnoter || n.dataset.jnouveau);
      const t = e.target.closest("[data-jtrace]"); if (t) { const id = t.dataset.jtrace; setTimeout(() => ouvrir(id), 400); }
    };
    const tout = z.querySelector("#rj-tout"); if (tout) tout.onclick = () => { jourVoirTout = !jourVoirTout; pageJournee(); };
    z.querySelector("#rj-ok").onclick = () => {
      regJour.actions = Math.max(1, Math.min(60, +z.querySelector("#rj-n").value || 10));
      regJour.apporteurs = Math.max(0, Math.min(20, +z.querySelector("#rj-a").value || 0));
      try { localStorage.setItem(CLE_JOUR, JSON.stringify(regJour)); } catch (e) { /* rien */ }
      toast("Réglages enregistrés"); pageJournee();
    };
  }

  /* ---------- Recruter : le formulaire habituel du pilote, déjà rempli ----------
     Presta : « Nouveau presta » (Créer et inviter ou Préparer sans inviter, table comptes_a_creer).
     Chef : « Nouveau chef » (table equipes). Quand la fenêtre se ferme, on regarde si la fiche a bien été créée :
     si oui, le prospect passe en Recruté ; sinon rien ne bouge. */
  function recruter(r) {
    const chef = r.sorte === "chef";
    const ouvrir = chef ? (typeof ficheCheffe === "function" ? () => ficheCheffe(null) : null) : (typeof nouveauPresta === "function" ? () => nouveauPresta(null) : null);
    if (!ouvrir) return toast("Le formulaire n'est pas disponible ici : crée-le depuis Équipe › Presta");
    if (chef && (typeof cacheEquipes === "undefined" || !cacheEquipes)) return toast("Les équipes ne sont pas encore chargées : ouvre Équipe › Réseau une fois, puis réessaie");
    const avant = Date.now();
    ouvrir();
    const form = document.getElementById(chef ? "fc" : "np"); if (!form) return;
    const mettre = (n, val) => { const c = form.elements[n]; if (c && val && !c.value) { c.value = val; c.dispatchEvent(new Event("input", { bubbles: true })); } };
    mettre("prenom", r.prenom); mettre(chef ? "nomc" : "nom", r.nom); mettre("email", r.email); mettre("telephone", r.telephone);
    if (chef) mettre("nom", "Équipe " + (r.prenom || r.nom || ""));
    if (!chef && /créer/i.test(r.statut_juridique || "") && form.elements.ae) form.elements.ae.checked = true;
    if (!chef && /salari/i.test(r.statut_juridique || "") && form.elements.statut) form.elements.statut.value = "salarie";
    const voile = form.closest(".voile");
    const garde = new MutationObserver(async () => {
      if (voile && document.body.contains(voile)) return;
      garde.disconnect();
      const cree = await verifierCree(r, chef, avant);
      if (!cree) return;
      /* Un chef n'est actif qu'après son premier client (SQL 82) : il passe d'abord en « essai », relance dans 15 jours */
      const enEssai = chef && sql82;
      await sb.from("recrues").update(enEssai ? { etape: "essai", relance_le: dansJours(15), profil_cree: cree } : { etape: "recrute", relance_le: null, profil_cree: cree }).eq("id", r.id);
      await sb.from("recrues_echanges").insert({ recrue_id: r.id, sorte: "etape", texte: (NOM_ETAPE[r.etape] || r.etape) + " → " + (enEssai ? NOM_ETAPE.essai : "Recruté") + " : " + cree });
      toast(enEssai ? nomR(r) + " : chef créé, en attente de son premier client" : nomR(r) + " recruté : " + cree);
      if (typeof onglet !== "undefined" && estProspection()) page();
    });
    garde.observe(document.body, { childList: true });
  }
  async function verifierCree(r, chef, avant) {
    const mots = sansAccent(nomR(r)).split(" ").filter(m => m.length > 1);
    const pareil = t => { const s = sansAccent(t); return mots.length && mots.every(m => s.includes(m)); };
    const depuis = new Date(avant - 60000).toISOString();
    try {
      if (chef) {
        const l = await q(sb.from("equipes").select("id,nom,cheffe_nom,cree_le").gte("cree_le", depuis));
        const e = l.find(x => pareil(x.cheffe_nom)); return e ? "chef, " + e.nom : null;
      }
      const l = await q(sb.from("comptes_a_creer").select("prenom,nom,etat,cree_le").gte("cree_le", depuis));
      const c = l.find(x => pareil(x.prenom + " " + x.nom)); return c ? (c.etat === "prepare" ? "fiche presta préparée" : "presta invité") : null;
    } catch (e) { return null; }
  }

  function exporter(liste) {
    const col = ["Prénom", "Nom", "Comme", "Étape", "Activités", "Portable", "E-mail", "Ville", "Trouvé par", "Statut", "SIRET", "Prochaine relance", "Rendez-vous", "Dernier contact", "Recruté le", "Note"];
    const cel = x => { x = String(x ?? ""); return /[";\n]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x; };
    const lignes = liste.map(r => [r.prenom, r.nom, SORTES[r.sorte], NOM_ETAPE[r.etape], (r.activites || []).join(", "), r.telephone, r.email, r.ville, r.source, r.statut_juridique, r.siret, r.relance_le, r.rdv_le ? heureFr(r.rdv_le) : "", r.dernier_contact ? heureFr(r.dernier_contact) : "", r.recrute_le, r.note].map(cel).join(";"));
    const blob = new Blob(["﻿" + [col.join(";"), ...lignes].join("\r\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "Recrutement OIKOS " + auj() + ".csv"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  /* Pour la page Aujourd'hui ou ailleurs : nombre de relances passées (null si le SQL 79 n'est pas lancé) */
  async function aRelancer() {
    const r = await sb.from("recrues").select("id", { count: "exact", head: true }).not("etape", "in", "(recrute,pas_interesse)").lte("relance_le", auj());
    return r.error ? null : r.count || 0;
  }

  /* ---------- Coller une annonce : on reprend portable, mail, prénom, source (27/11/2026) ---------- */
  function lireAnnonce(t, f) {
    const mettre = (n, val) => { const c = f.elements[n]; if (c && val && !c.value) c.value = val; };
    const tel = (t.match(/(?:\+33\s?|0)[1-9](?:[\s.\-]?\d{2}){4}/) || [])[0];
    const mail = (t.match(/[\w.+\-]+@[\w\-]+\.[\w.\-]+/) || [])[0];
    const pr = (t.match(/(?:je m'appelle|je me nomme|je suis|moi c'est|pr[ée]nom\s*:)\s+([A-ZÀ-Ý][a-zà-ÿ\-]{1,20})/) || [])[1];
    mettre("telephone", tel); mettre("email", mail && mail.toLowerCase()); mettre("prenom", pr);
    const bas = sansAccent(t);
    const src = /leboncoin/.test(bas) ? "Leboncoin" : /yoopies/.test(bas) ? "Yoopies" : /facebook/.test(bas) ? "Facebook" : /indeed/.test(bas) ? "Indeed" : "";
    if (src && !f.source.value) f.source.value = src;
    if (/\bcesu\b/.test(bas) && !f.statut_juridique.value) f.statut_juridique.value = "En CESU (structure à créer)";
    if (/menage|repassage|entretien/.test(bas)) { const c = f.querySelector("[name=act][value='Ménage']"); if (c) c.checked = true; }
    if (!f.note.value || f.note.dataset.annonce === "1") { f.note.value = "Annonce : " + t.trim().slice(0, 3980); f.note.dataset.annonce = "1"; }
  }

  /* ---------- Trouver des profils : l'annuaire officiel des entreprises (recherche-entreprises.api.gouv.fr) — 27/11/2026 ----------
     Public, gratuit, sans clé. Donne le nom, la commune et la date de création, jamais le téléphone ni le mail.
     Celles qui ont refusé la prospection commerciale (opposition_diffusion_commerciale) sont retirées d'office.
     On ne garde ni la date de naissance ni l'adresse. L'annuaire ne trie pas par date : on lit tout puis on trie,
     et on garde la liste un jour dans ce navigateur ; passé un jour, la recherche se relance toute seule à l'ouverture
     et celles apparues depuis la recherche précédente portent l'étiquette « nouvelle » (27/11/2026). Les CESU n'ont pas de liste publique : on les note à la main. */
  const NAF = [["81.21Z", "Ménage (nettoyage courant)"], ["88.10A", "Aide à domicile"], ["81.22Z", "Nettoyage spécialisé"], ["96.09Z", "Autres services à la personne (beaucoup de hors sujet)"]];
  const NOM_NAF = Object.fromEntries(NAF);
  const DEPUIS = [[6, "6 derniers mois"], [12, "12 derniers mois"], [24, "2 ans"], [60, "5 ans"], [0, "Toutes"]];
  const DEPTS = { "13": "Bouches-du-Rhône", "83": "Var", "84": "Vaucluse", "04": "Alpes-de-Haute-Provence", "06": "Alpes-Maritimes", "30": "Gard" };
  const CLE_REG = "oikos-rc-trouver", CLE_MASQ = "oikos-rc-masques", CLE_CACHE = "oikos-rc-annuaire", CLE_VUS = "oikos-rc-vus";
  const lire = (k, d) => { try { const x = JSON.parse(localStorage.getItem(k)); return x ?? d; } catch (e) { return d; } };
  const ecrire = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
  const pause = ms => new Promise(r => setTimeout(r, ms));
  const joli = s => String(s || "").toLowerCase().replace(/(^|[\s\-'])(\p{L})/gu, (m, a, b) => a + b.toUpperCase());
  const reg = Object.assign({ dep: "13", cp: "", naf: ["81.21Z"], ei: true, depuis: 12, texte: "" }, lire(CLE_REG, {}));
  let annuaire = null, enCharge = false, montrer = 30, seulNouv = false, enFond = false;
  /* 27/11/2026 : la liste lue est gardée dans IndexedDB (beaucoup plus de place que localStorage, que l'appli presta et
     l'espace chef partagent sur la même adresse : plein, il forçait une recherche complète à chaque ouverture).
     Elle s'affiche tout de suite, quel que soit son âge ; passé 7 jours, elle se remet à jour en arrière-plan.
     L'annuaire n'a ni filtre ni tri par date de création : une mise à jour relit forcément tout. */
  const MAJ_JOURS = 7;
  const idb = () => new Promise((ok, ko) => { try { const r = indexedDB.open("oikos-prospection", 1); r.onupgradeneeded = () => r.result.createObjectStore("kv"); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); } catch (e) { ko(e); } });
  async function garderLire(k, d) {
    try { const db = await idb(); const v = await new Promise((ok, ko) => { const q2 = db.transaction("kv").objectStore("kv").get(k); q2.onsuccess = () => ok(q2.result); q2.onerror = () => ko(q2.error); }); db.close(); if (v !== undefined) return v; } catch (e) { /* IndexedDB absent : localStorage */ }
    return lire(k, d);
  }
  async function garderEcrire(k, v) {
    try { const db = await idb(); await new Promise((ok, ko) => { const t = db.transaction("kv", "readwrite"); t.objectStore("kv").put(v, k); t.oncomplete = ok; t.onerror = () => ko(t.error); }); db.close();
      try { localStorage.removeItem(k); } catch (e) { /* rien */ } return true; } catch (e) { return ecrire(k, v); }
  }

  function versProfil(u, naf) {
    if (u.opposition_diffusion_commerciale) return null;
    const m = (u.matching_etablissements || []).find(x => x.etat_administratif === "A") || u.siege || {};
    const d = (u.dirigeants || []).find(x => x.type_dirigeant === "personne physique");
    const ens = (String(u.nom_complet || "").match(/\(([^)]+)\)\s*$/) || [])[1] || "";
    const cp = /^\d{5}$/.test(m.code_postal || "") ? m.code_postal : "";
    return { s: u.siren, t: m.siret || (u.siege || {}).siret || "", p: d ? joli(String(d.prenoms || "").split(/\s+/)[0]) : "", n: d ? joli(String(d.nom || "").replace(/\s*\([^)]*\)/g, "")) : "",
      c: joli(String(u.nom_complet || "").replace(/\s*\([^)]*\)\s*$/, "")), e: joli(ens), v: joli(m.libelle_commune || (u.siege || {}).libelle_commune || ""), cp,
      d: u.date_creation || "", a: naf, ei: /^1/.test(String(u.nature_juridique || "")) };
  }
  const cleCache = () => [reg.dep, reg.cp, reg.naf.slice().sort().join("+"), reg.ei ? "ei" : "tout"].join("|");

  async function lirePage(params, n) {
    for (let essai = 0; essai < 5; essai++) {
      const r = await fetch("https://recherche-entreprises.api.gouv.fr/search?" + params + "&per_page=25&page=" + n);
      if (r.status === 429) { await pause(1500 * (essai + 1)); continue; }
      if (!r.ok) throw new Error("réponse " + r.status);
      return r.json();
    }
    throw new Error("l'annuaire est saturé, réessaie dans une minute");
  }

  async function chargerAnnuaire(suivi) {
    const tous = new Map();
    const zone = reg.cp ? "code_postal=" + encodeURIComponent(reg.cp.replace(/[^\d,]/g, "")) : "departement=" + encodeURIComponent(reg.dep);
    for (const naf of reg.naf) {
      const base = zone + "&activite_principale=" + naf + "&etat_administratif=A" + (reg.ei ? "&est_entrepreneur_individuel=true" : "");
      const garder = j => (j.results || []).forEach(u => { if (!tous.has(u.siren)) { const x = versProfil(u, naf); if (x) tous.set(u.siren, x); } });
      const p1 = await lirePage(base, 1);
      const nb = Math.min(p1.total_pages || 1, 400);
      garder(p1);
      let fait = 1; suivi(NOM_NAF[naf], fait, nb);
      const reste = Array.from({ length: Math.max(nb - 1, 0) }, (_, i) => i + 2);
      const ouvrier = async () => { while (reste.length) { const n = reste.shift(); garder(await lirePage(base, n)); fait++; suivi(NOM_NAF[naf], fait, nb); await pause(450); } };
      await Promise.all([ouvrier(), ouvrier(), ouvrier()]);
    }
    const res = { cle: cleCache(), quand: Date.now(), liste: [...tous.values()], nouveaux: [] };
    /* « Nouvelle » = pas là à la recherche précédente avec les mêmes réglages (rien la toute première fois) */
    const vus = (await garderLire(CLE_VUS, {})) || {}, avant = vus[res.cle];
    if (avant && avant.length) { const a = new Set(avant); res.nouveaux = res.liste.filter(x => !a.has(x.s)).map(x => x.s); }
    vus[res.cle] = res.liste.map(x => x.s);
    for (const k of Object.keys(vus)) if (k !== res.cle && Object.keys(vus).length > 4) delete vus[k];
    await garderEcrire(CLE_VUS, vus);
    await garderEcrire(CLE_CACHE, res);
    return res;
  }

  const moisDepuis = d => { if (!d) return null; const a = new Date(d + "T12:00:00"), b = new Date(); return (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth(); };
  const depuisQuand = d => { const m = moisDepuis(d); return m < 1 ? "moins d'un mois" : m < 24 ? m + " mois" : Math.floor(m / 12) + " ans"; };
  const age = d => { const m = moisDepuis(d); if (m === null) return ""; if (m < 1) return "ce mois-ci"; if (m < 24) return "il y a " + m + " mois"; return "il y a " + Math.floor(m / 12) + " ans"; };

  /* Version simple (27/11/2026, « je comprends rien ») : une liste, deux boutons par personne, les réglages repliés en bas. */
  async function pageTrouver() {
    if (annuaire && annuaire.cle !== cleCache()) annuaire = null;
    if (!annuaire) { const c = await garderLire(CLE_CACHE, null); if (c && c.cle === cleCache() && Array.isArray(c.liste)) annuaire = c; }
    const vieux = !!annuaire && Date.now() - annuaire.quand > MAJ_JOURS * 864e5;
    const nouv = new Set(annuaire ? annuaire.nouveaux || [] : []);
    if (!nouv.size) seulNouv = false;
    const recrues = (await charger()) || [];
    const dejaSiret = new Set(recrues.map(r => String(r.siret || "").replace(/\s/g, "")).filter(Boolean));
    const dejaSiren = new Set([...dejaSiret].map(x => x.slice(0, 9)));
    const dejaNom = new Set(recrues.map(r => sansAccent(nomR(r))));
    const masques = new Set(lire(CLE_MASQ, []));
    const deja = x => dejaSiret.has(x.t) || dejaSiren.has(x.s) || dejaNom.has(sansAccent((x.p + " " + x.n).trim() || x.c));
    const l = (annuaire ? annuaire.liste : []).filter(x => !masques.has(x.s) && !deja(x) && (!seulNouv || nouv.has(x.s))
      && (!reg.depuis || (moisDepuis(x.d) ?? 999) < reg.depuis));
    l.sort((a, b) => (b.d || "").localeCompare(a.d || ""));
    const nomDep = reg.cp ? "les codes postaux " + reg.cp : (reg.dep === "13" ? "les Bouches-du-Rhône" : DEPTS[reg.dep] || "le " + reg.dep);
    const depuisTxt = reg.depuis === 12 ? "depuis moins d'un an" : reg.depuis ? "depuis moins de " + reg.depuis + " mois" : "";
    const carte = x => `<div class="rt-carte">
        <div class="rt-qui"><b>${E((x.p + " " + x.n).trim() || x.c)}</b>${nouv.has(x.s) ? ` <span class="rc-tag ok">nouvelle</span>` : ""}
          <span class="rc-m">${E(x.v || "?")}${x.d ? " · à son compte depuis " + E(depuisQuand(x.d)) : ""}</span></div>
        <div class="rt-choix"><button class="btn primary" type="button" data-prendre="${E(x.s)}">À démarcher</button><button class="btn" type="button" data-masquer="${E(x.s)}">Non</button></div></div>`;
    let corps;
    if (enCharge || !annuaire) corps = `<div class="card"><p style="margin:0;font-size:17px">Je cherche les femmes de ménage dans ${E(nomDep)}…</p><p class="muted" id="rt-suivi" style="margin:6px 0 0">Ça prend environ une minute.</p></div>`;
    else corps = `<p style="font-size:17px;margin:6px 0 2px"><b>${l.length}</b> femme${l.length > 1 ? "s" : ""} de ménage à leur compte ${depuisTxt} dans ${E(nomDep)}.</p>
        <p class="muted" style="margin:0 0 10px">Les plus récentes en haut. « À démarcher » la met dans Ma liste, « Non » la fait disparaître.</p>
        <p class="muted small" style="margin:0 0 10px;display:flex;gap:8px;align-items:center;flex-wrap:wrap"><span id="rt-fond">${enFond ? "Mise à jour en arrière-plan… vous pouvez continuer." : "Liste du " + E(new Date(annuaire.quand).toLocaleDateString("fr-FR", { day: "numeric", month: "long" })) + ", remise à jour toute seule tous les " + MAJ_JOURS + " jours."}</span>${enFond ? "" : `<button class="btn flat" type="button" id="rt-maj" style="padding:4px 8px">Mettre à jour maintenant</button>`}</p>
        ${nouv.size ? `<p style="margin:0 0 10px"><button class="chip" id="rt-nouv" aria-pressed="${seulNouv}">Seulement les nouvelles (${nouv.size})</button></p>` : ""}
        <div class="rt-liste">${l.slice(0, montrer).map(carte).join("") || `<p class="muted">Plus personne à voir.</p>`}</div>
        ${l.length > montrer ? `<p><button class="btn" id="rt-plus">Voir les suivantes</button></p>` : ""}`;
    const z = contenu(`<div class="row" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px"><h1 style="margin:0">Trouver des femmes de ménage</h1>
        <button class="btn" id="rt-retour">‹ Retour</button></div>
      ${corps}
      <details style="margin-top:22px"><summary class="muted" style="cursor:pointer">Changer de département ›</summary>
        <div class="card" style="margin-top:8px"><div class="rc-form">
          <label>Département<input id="rt-dep" maxlength="3" value="${E(reg.dep)}"></label>
          <label>Ou codes postaux<input id="rt-cp" maxlength="200" placeholder="13009, 13010" value="${E(reg.cp)}"></label>
          <label>À leur compte depuis<select id="rt-depuis">${DEPUIS.map(([k, t]) => `<option value="${k}" ${k === reg.depuis ? "selected" : ""}>${t}</option>`).join("")}</select></label></div>
          <div style="margin-top:10px"><span class="muted small">Métiers</span><div class="rc-cases">${NAF.map(([k, t]) => `<label class="chk" style="margin:0"><input type="checkbox" name="rt-naf" value="${k}" ${reg.naf.includes(k) ? "checked" : ""}>${t}</label>`).join("")}</div></div>
          <label class="chk" style="margin:10px 0 0"><input type="checkbox" id="rt-ei" ${reg.ei ? "checked" : ""}>Seulement les auto-entrepreneurs</label>
          <div class="row" style="margin-top:10px;gap:8px;flex-wrap:wrap"><button class="btn primary" id="rt-go" ${enCharge ? "disabled" : ""}>Chercher</button>
            ${masques.size ? `<button class="btn flat" id="rt-demasq">Remontrer les ${masques.size} mises de côté</button>` : ""}</div>
          <p class="muted small" style="margin:10px 0 0">Source : l'annuaire officiel des entreprises (public). Il ne donne pas les numéros : le bouton « Trouver son numéro » t'attend dans Ma liste. Celles qui refusent la prospection sont déjà retirées.</p></div></details>`);
    const lireReglages = () => {
      reg.dep = z.querySelector("#rt-dep").value.trim().toUpperCase() || "13"; reg.cp = z.querySelector("#rt-cp").value.trim();
      reg.depuis = +z.querySelector("#rt-depuis").value; reg.ei = z.querySelector("#rt-ei").checked;
      reg.naf = [...z.querySelectorAll("[name=rt-naf]:checked")].map(x => x.value); ecrire(CLE_REG, reg);
    };
    const lancer = async () => {
      if (!reg.naf.length) return toast("Coche au moins un métier");
      if (!reg.cp && !/^(\d{2,3}|2[AB])$/.test(reg.dep)) return toast("Département non reconnu : écris par exemple 13");
      enCharge = true; annuaire = null; await pageTrouver();
      try {
        annuaire = await chargerAnnuaire((quoi, fait, nb) => { const s = document.getElementById("rt-suivi"); if (s) s.textContent = "Page " + fait + " sur " + nb + "…"; });
        montrer = 30;
      } catch (e) { toast("L'annuaire n'a pas répondu : " + e.message); }
      enCharge = false; pageTrouver();
    };
    z.querySelector("#rt-retour").onclick = () => aller("liste");
    z.querySelector("#rt-depuis").onchange = () => { lireReglages(); montrer = 30; if (annuaire) pageTrouver(); };
    z.querySelector("#rt-go").onclick = () => { lireReglages(); lancer(); };
    const nv = z.querySelector("#rt-nouv"); if (nv) nv.onclick = () => { seulNouv = !seulNouv; montrer = 30; pageTrouver(); };
    const plus = z.querySelector("#rt-plus"); if (plus) plus.onclick = () => { montrer += 30; pageTrouver(); };
    const dm = z.querySelector("#rt-demasq"); if (dm) dm.onclick = () => { ecrire(CLE_MASQ, []); pageTrouver(); };
    const mj = z.querySelector("#rt-maj"); if (mj) mj.onclick = () => majFond();
    z.onclick = e => {
      const p = e.target.closest("[data-prendre]"); if (p) return prendre(l.filter(x => x.s === p.dataset.prendre));
      const m = e.target.closest("[data-masquer]"); if (m) { masques.add(m.dataset.masquer); ecrire(CLE_MASQ, [...masques]); pageTrouver(); }
    };
    if (!annuaire && !enCharge && reg.naf.length) lancer();
    else if (vieux && !enFond && !enCharge && reg.naf.length) majFond();
  }

  /* Mise à jour en arrière-plan : la liste gardée reste affichée et utilisable pendant la lecture de l'annuaire */
  async function majFond() {
    if (enFond || enCharge) return;
    enFond = true;
    const ici = () => vue === "trouver" && (typeof onglet === "undefined" || onglet === "prospect-trouver");
    if (ici()) await pageTrouver();
    try {
      const res = await chargerAnnuaire((quoi, fait, nb) => { const s = document.getElementById("rt-fond"); if (s) s.textContent = "Mise à jour en arrière-plan : page " + fait + " sur " + nb + "… vous pouvez continuer."; });
      if (res.cle === cleCache()) annuaire = res;
      const n = (res.nouveaux || []).length;
      toast("Liste des femmes de ménage à jour" + (n ? " : " + n + " nouvelle" + (n > 1 ? "s" : "") : ", rien de nouveau"));
    } catch (e) { toast("Mise à jour impossible pour l'instant : " + e.message + ". La liste gardée reste affichée."); }
    enFond = false;
    if (ici()) pageTrouver();
  }

  /* ---------- Historique : tous ceux qui ont été contactés, jour par jour (27/11/2026) ----------
     Lit recrues_echanges (appels, SMS, mails, rendez-vous, changements d'étape…) + la date d'ajout de chaque fiche.
     Clic sur un nom = sa fiche. Rien n'est écrit ici. */
  let hPeriode = "mois", hCherche = "", hSorte = "tout";
  async function pageHisto() {
    const liste = await charger();
    if (liste === null) return contenu(`<h1>Historique</h1><div class="card"><p>La base n'est pas encore prête : lance d'abord le SQL 79.</p></div>`);
    const parId = Object.fromEntries(liste.map(r => [r.id, r]));
    const ech = await q(sb.from("recrues_echanges").select("*").order("le", { ascending: false }).limit(2000));
    const debut = hPeriode === "semaine" ? dansJours(-6) : hPeriode === "mois" ? auj().slice(0, 8) + "01" : hPeriode === "3mois" ? dansJours(-90) : "";
    const jourDe = d => { d = new Date(d); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
    /* Un contact = appel, SMS, mail, WhatsApp, rendez-vous, livret, ou passage à « Contacté » et au-delà par le bouton */
    const estContact = x => !["etape", "note", "ajout"].includes(x.sorte) || (x.sorte === "etape" && /→ (Contacté|Rendez-vous|Intéressé|Recruté)/.test(x.texte || ""));
    let ev = ech.filter(x => parId[x.recrue_id]).map(x => ({ r: parId[x.recrue_id], le: x.le, sorte: x.sorte, texte: x.texte }))
      .concat(liste.map(r => ({ r, le: r.cree_le, sorte: "ajout", texte: r.source ? "Trouvée via " + r.source : "" })));
    ev = ev.filter(x => (!debut || jourDe(x.le) >= debut) && (hSorte === "tout" || (hSorte === "contacts" ? estContact(x) : x.sorte === hSorte))
      && (!hCherche || sansAccent(nomR(x.r) + " " + (x.r.ville || "") + " " + (x.texte || "")).includes(sansAccent(hCherche))));
    ev.sort((a, b) => String(b.le).localeCompare(String(a.le)));
    const contactes = new Set(ech.filter(x => estContact(x) && (!debut || jourDe(x.le) >= debut)).map(x => x.recrue_id));
    const NOMS = Object.assign({}, ECHANGES, { ajout: "Ajoutée à la liste" }), ICOS = Object.assign({}, ECH_ICO, { ajout: "plus" });
    let jour = "", html = "";
    for (const x of ev.slice(0, 400)) {
      const j = jourDe(x.le);
      if (j !== jour) { jour = j; const t = new Date(j + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" }); html += `<h3 class="rh-jour">${E(t.charAt(0).toUpperCase() + t.slice(1))}</h3>`; }
      const h = new Date(x.le); const heure = h.getHours() + " h " + String(h.getMinutes()).padStart(2, "0");
      html += `<div class="rh-ligne"><span class="rh-heure">${heure}</span><span class="rh-type">${IC(ICOS[x.sorte] || "stylo")} ${E(NOMS[x.sorte] || x.sorte)}</span>
        <span class="rh-qui"><button class="rc-nom" type="button" data-fiche="${x.r.id}" style="flex:none"><b style="display:inline;text-decoration:underline">${E(nomR(x.r))}</b></button> <span class="rc-tag ${x.r.etape === "recrute" ? "ok" : x.r.etape === "pas_interesse" ? "non" : ""}">${E(NOM_ETAPE[x.r.etape] || "")}</span>${x.texte ? `<br><span class="rc-m">${E(x.texte)}</span>` : ""}</span></div>`;
    }
    const per = [["semaine", "7 derniers jours"], ["mois", "Ce mois-ci"], ["3mois", "3 derniers mois"], ["tout", "Depuis le début"]];
    const sor = [["tout", "Tout"], ["contacts", "Seulement les contacts"], ["ajout", "Ajouts"], ["etape", "Étapes"], ["note", "Notes"]];
    const z = contenu(`<h1 style="margin:0">Historique</h1>
      <p class="muted" style="margin:4px 0 10px">Tout ce qui s'est passé avec les personnes démarchées, les plus récents en haut. Clique sur un nom pour ouvrir sa fiche.</p>
      <div class="rc-chiffres"><div><b>${contactes.size}</b><span>personne${contactes.size > 1 ? "s" : ""} contactée${contactes.size > 1 ? "s" : ""}${debut ? "" : " en tout"}</span></div>
        <div><b>${ev.filter(x => x.sorte === "ajout").length}</b><span>ajoutée${ev.filter(x => x.sorte === "ajout").length > 1 ? "s" : ""} à la liste</span></div>
        <div><b>${ev.filter(x => x.sorte === "etape" && /→ Recruté/.test(x.texte || "")).length}</b><span>recrutée(s)</span></div></div>
      ${bilanSources(liste, debut)}
      <div class="rc-barre">${per.map(([k, t]) => `<button class="chip" data-per="${k}" aria-pressed="${hPeriode === k}">${t}</button>`).join("")}</div>
      <div class="rc-barre"><input type="search" id="rh-cherche" placeholder="Chercher un nom, une ville…" value="${E(hCherche)}">
        <select id="rh-sorte" style="padding:8px 10px;border-radius:10px;border:1px solid var(--line,#ccc);font:inherit;background:var(--bg,#fff);color:inherit">${sor.map(([k, t]) => `<option value="${k}" ${k === hSorte ? "selected" : ""}>${t}</option>`).join("")}</select>
        <button class="btn" id="rh-csv">${IC("doc")} Exporter</button></div>
      ${html || `<div class="card"><p style="margin:0">Rien sur cette période.</p></div>`}
      ${ev.length > 400 ? `<p class="muted small">Les 400 plus récents sont affichés : réduis la période ou exporte pour tout voir.</p>` : ""}`);
    z.onclick = e => {
      const p = e.target.closest("[data-per]"); if (p) { hPeriode = p.dataset.per; return pageHisto(); }
      const b = e.target.closest("[data-fiche]"); if (b) return fiche(parId[b.dataset.fiche]);
    };
    z.querySelector("#rh-sorte").onchange = e => { hSorte = e.target.value; pageHisto(); };
    const c = z.querySelector("#rh-cherche");
    c.oninput = () => { hCherche = c.value; const pos = c.selectionStart; pageHisto().then(() => { const n = document.getElementById("rh-cherche"); if (n) { n.focus(); n.setSelectionRange(pos, pos); } }); };
    z.querySelector("#rh-csv").onclick = () => {
      const cel = x => { x = String(x ?? ""); return /[";\n]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x; };
      const lignes = ev.map(x => [heureFr(x.le), NOMS[x.sorte] || x.sorte, nomR(x.r), x.r.ville, x.r.telephone, NOM_ETAPE[x.r.etape], x.texte].map(cel).join(";"));
      const blob = new Blob(["﻿" + [["Quand", "Quoi", "Qui", "Ville", "Portable", "Étape aujourd'hui", "Détail"].join(";"), ...lignes].join("\r\n")], { type: "text/csv;charset=utf-8" });
      const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "Historique prospection OIKOS " + auj() + ".csv"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    };
  }

  /* Bilan : quelle source marche (Protocole, section 7). Les fiches ajoutées sur la période, sans les apporteurs. */
  function bilanSources(liste, debut) {
    const l = liste.filter(r => r.sorte !== "apporteur" && (!debut || jourLocal(r.cree_le) >= debut));
    if (!l.length) return "";
    const parId = cacheParId;
    const cle = r => r.recommande_par || r.recommande_par_texte
      ? "Recommandée" + (r.recommande_par && parId[r.recommande_par] && parId[r.recommande_par].sorte === "apporteur" ? " par " + (parId[r.recommande_par].client_id ? "un client" : parId[r.recommande_par].presta_id ? "un presta" : "un apporteur") : r.recommande_par ? " par une collègue" : "")
      : r.source || "Non dit";
    const g = {};
    for (const r of l) {
      const k = cle(r), x = g[k] || (g[k] = { n: 0, contact: 0, qualif: 0, rdv: 0, gagne: 0 });
      x.n++; if (r.dernier_contact || r.etape !== "a_contacter") x.contact++; if (qualifiee(r)) x.qualif++; if (r.rdv_le) x.rdv++; if (["essai", "recrute"].includes(r.etape)) x.gagne++;
    }
    const lignes = Object.entries(g).sort((a, b) => b[1].gagne - a[1].gagne || b[1].qualif - a[1].qualif || b[1].n - a[1].n);
    return `<details style="margin:10px 0"><summary style="cursor:pointer;font-weight:600">Quelle source marche</summary>
      <table class="rj-bilan"><thead><tr><th>D'où elle vient</th><th>Ajoutées</th><th>Contactées</th><th>Profil chef</th><th>Rendez-vous</th><th>Recrutées</th></tr></thead>
      <tbody>${lignes.map(([k, x]) => `<tr><td>${E(k)}</td><td>${x.n}</td><td>${x.contact}</td><td>${x.qualif}</td><td>${x.rdv}</td><td><b>${x.gagne}</b></td></tr>`).join("")}</tbody></table>
      <p class="muted small" style="margin:6px 0 0">Fiches ajoutées sur la période choisie. « Profil chef » = 3 ou 4 bonnes réponses aux 4 questions. « Recrutées » compte aussi les chefs créés qui attendent leur premier client.</p></details>`;
  }

  async function prendre(lot) {
    if (!lot.length) return;
    const lignes = lot.map(x => ({ prenom: x.p || null, nom: x.n || (x.p ? null : x.c), sorte: "presta", etape: "a_contacter",
      activites: x.a === "88.10A" || x.a === "96.09Z" ? [] : ["Ménage"], ville: x.v || null, source: "Annuaire officiel",
      statut_juridique: x.ei ? "Auto-entrepreneur" : "Société", siret: x.t || null, relance_le: null, /* 27/11 : plus de relance du jour (tout passait en rouge) ; « Ma journée » les propose en dernier */
      note: ["Trouvée dans l'annuaire officiel le " + new Date().toLocaleDateString("fr-FR") + ".", x.e ? "Enseigne : " + x.e + "." : "",
        x.d ? "Entreprise créée le " + new Date(x.d + "T12:00:00").toLocaleDateString("fr-FR") + " (" + (NOM_NAF[x.a] || x.a) + ")." : "", "Pas de numéro dans l'annuaire : bouton « Trouver son numéro »."].filter(Boolean).join(" ") }));
    const { error } = await sb.from("recrues").insert(lignes);
    if (error) return toast("Ça n'a pas marché : " + error.message);
    toast(lot.length === 1 ? ((lot[0].p + " " + lot[0].n).trim() || lot[0].c) + " est dans ta liste, à contacter" : lot.length + " personnes ajoutées à ta liste");
    pageTrouver();
  }

  window.RecrutementOikos = { page, aRelancer, journee: () => { vue = "jour"; return page(); }, liste: () => { vue = "liste"; return page(); }, trouver: () => { vue = "trouver"; return page(); }, historique: () => { vue = "histo"; return page(); } };

})();
