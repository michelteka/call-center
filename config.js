// =====================================================================
//  Configuration d'un client (un fichier par déploiement)
// =====================================================================
window.CRM_CONFIG = {
  // 1. Projet Supabase du client (Supabase > Project Settings > API)
  //    La clé "anon" est publique par conception : la sécurité vient de la table "team".
  SUPABASE_URL: "https://cthghtcwkxmhzlgscguf.supabase.co/rest/v1/",
  SUPABASE_ANON_KEY: "sb_publishable_2-HV7oPOwT1040VpzDvuiw_klfDhoIs",

  // 2. Marque par défaut (le client peut ensuite la changer dans Réglages > Personnalisation)
  BRAND: {
    name: "CRM appels",          // nom affiché
    company: "",                 // nom de l'entreprise, utilisé dans les rapports
    color: "#e6261f",            // couleur principale (format #RRGGBB)
    logo: ""                     // URL https d'un logo, ou laissez vide (initiales)
  },

  // 3. Pays : normalisation des numéros de téléphone
  //    Cameroun : 237 / 9 chiffres / commence par 6 ou 2
  //    Côte d'Ivoire : 225 / 10 / "0" · Sénégal : 221 / 9 / "73" · Gabon : 241 / 8 / "06"
  PHONE: { countryCode: "237", localLength: 9, localPrefixes: "62" },

  // 4. (Optionnel) villes à reconnaître en plus : "orthographe sans accent": "Nom affiché"
  CITIES: {
    // "abidjan": "Abidjan", "cocody": "Abidjan"
  }
};
