import { teamCountryCode } from './pongistes'

/**
 * Nationalités par code de pays (mêmes codes que TEAM_COUNTRIES), au masculin ; plusieurs formes séparées par « ; ».
 * Le féminin est déduit (`feminine`), ou écrit après une barre quand il est irrégulier (« grec/grecque »).
 * Corée du Sud : « Corée » et « coréen » tout court comptent aussi (au ping, c'est elle qu'on veut dire).
 */
const RAW = `
af afghan;af za sud-africain;za al albanais dz algérien de allemand ad andorran ao angolais ag antiguayen;antiguais sa saoudien
ar argentin am arménien au australien at autrichien az azerbaïdjanais;azéri bs bahamien;bahaméen bh bahreïnien;bahreïni bd bangladais;bangladeshi/bangladeshi bb barbadien
be belge bz bélizien bj béninois bt bhoutanais by biélorusse;bélarusse mm birman bo bolivien ba bosnien;bosniaque bw botswanais;botswanéen br brésilien
bn brunéien bg bulgare bf burkinabé/burkinabée;burkinabè/burkinabè bi burundais kh cambodgien cm camerounais ca canadien cv cap-verdien;capverdien cl chilien cn chinois
cy chypriote co colombien km comorien cg congolais cd congolais kp nord-coréen kr sud-coréen;coréen;corée cr costaricain;costaricien ci ivoirien hr croate
cu cubain dk danois dj djiboutien dm dominiquais eg égyptien ae émirati;émirien ec équatorien er érythréen es espagnol sz swazi/swazie;eswatinien
ee estonien us américain;états-unien et éthiopien fj fidjien fi finlandais;finnois fr français ga gabonais gm gambien ge géorgien gh ghanéen
gr grec/grecque gd grenadien gt guatémaltèque gn guinéen gq équatoguinéen;équato-guinéen gw bissau-guinéen;bissaoguinéen gy guyanien ht haïtien hn hondurien hu hongrois
in indien id indonésien iq irakien;iraquien ir iranien ie irlandais is islandais il israélien it italien jm jamaïcain;jamaïquain jp japonais
jo jordanien kz kazakh;kazakhstanais;kazakhe ke kényan;kenyan kg kirghize;kirghiz ki kiribatien kw koweïtien la laotien ls lésothien lv letton/lettone;letton lb libanais
lr libérien ly libyen li liechtensteinois lt lituanien lu luxembourgeois mk macédonien;macédonien du nord/macédonienne du nord mg malgache my malaisien mw malawien;malawite mv maldivien
ml malien mt maltais ma marocain mh marshallais mu mauricien mr mauritanien mx mexicain fm micronésien md moldave mc monégasque
mn mongol me monténégrin mz mozambicain na namibien nr nauruan np népalais ni nicaraguayen ne nigérien ng nigérian no norvégien
nz néo-zélandais om omanais ug ougandais uz ouzbek;ouzbèke pk pakistanais pw palaosien;palaois pa panaméen;panamien pg papouasien;papou-néo-guinéen;papou py paraguayen nl néerlandais;hollandais
pe péruvien ph philippin pl polonais pt portugais qa qatari/qatarie;qatarien cf centrafricain do dominicain cz tchèque ro roumain gb britannique;anglais
ru russe rw rwandais kn christophien;kittitien sm saint-marinais vc saint-vincentais;vincentais lc saint-lucien sb salomonais;salomonien sv salvadorien ws samoan;samoen st santoméen
sn sénégalais rs serbe sc seychellois sl sierra-léonais;sierraléonais sg singapourien sk slovaque si slovène so somalien sd soudanais ss sud-soudanais
lk sri-lankais;srilankais se suédois ch suisse/suissesse;suisse sr surinamais;surinamien sy syrien tj tadjik tz tanzanien td tchadien th thaïlandais;thaï/thaïe tl timorais;est-timorais
tg togolais to tongien;tonguien tt trinidadien;trinitéen tn tunisien tm turkmène tr turc/turque tv tuvaluan;tuvaluen ua ukrainien uy uruguayen vu vanuatuan;vanuatais
ve vénézuélien vn vietnamien;viêtnamien ye yéménite zm zambien zw zimbabwéen va vatican ps palestinien xk kosovar tw taïwanais
gb-eng anglais;britannique gb-wls gallois;britannique gb-sct écossais;britannique pr portoricain hk hongkongais mo macanais
`

/** Féminin régulier d'une nationalité (« allemand » → « allemande », « brésilien » → « brésilienne »). */
function feminine(m: string): string {
  if (m.endsWith('e') || m.endsWith('i')) return m
  if (m.endsWith('en')) return `${m}ne`
  return `${m}e`
}

function parse(raw: string): Map<string, string[]> {
  // « code forme;forme… » à la suite ; une forme peut contenir des espaces (« macédonien du nord »).
  const codes = raw.trim().split(/\s+(?=(?:[a-z]{2}|gb-(?:eng|wls|sct))\s)(?!du\s)/)
  return new Map(codes.map((entry) => {
    const cut = entry.indexOf(' ')
    const forms = entry.slice(cut + 1).split(';').flatMap((f) => {
      const [m, f2] = f.trim().split('/')
      return [m, f2 ?? feminine(m)]
    })
    return [entry.slice(0, cut), [...new Set(forms)]] as const
  }))
}

const NATIONALITIES = parse(RAW)

/** Nationalités (masculin et féminin) d'un pays de jeu, d'après son nom ; vide s'il est inconnu. */
export function nationalitiesOf(countryName: string): string[] {
  return NATIONALITIES.get(teamCountryCode(countryName) ?? '') ?? []
}
