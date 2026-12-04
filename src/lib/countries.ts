import { normalizeAnswer } from '@/lib/matching'

export interface Country {
  code: string
  name: string
  aliases: string[]
}

/**
 * Format compact : `code|Nom|alias1;alias2`.
 * Les 193 États membres de l'ONU, plus le Vatican, la Palestine, le Kosovo et Taïwan.
 * Les alias ne doivent jamais être ambigus (« Corée », « Amérique » en sont exclus).
 */
const RAW = `
af|Afghanistan|
za|Afrique du Sud|
al|Albanie|
dz|Algérie|
de|Allemagne|
ad|Andorre|
ao|Angola|
ag|Antigua-et-Barbuda|Antigua et Barbuda;Antigua
sa|Arabie saoudite|Arabie;Arabie séoudite
ar|Argentine|
am|Arménie|
au|Australie|
at|Autriche|
az|Azerbaïdjan|Azerbaidjan
bs|Bahamas|
bh|Bahreïn|Bahrein
bd|Bangladesh|
bb|Barbade|
be|Belgique|
bz|Belize|
bj|Bénin|
bt|Bhoutan|
by|Biélorussie|Bélarus;Belarus
mm|Birmanie|Myanmar
bo|Bolivie|
ba|Bosnie-Herzégovine|Bosnie;Bosnie et Herzégovine
bw|Botswana|
br|Brésil|
bn|Brunei|Brunei Darussalam
bg|Bulgarie|
bf|Burkina Faso|Burkina
bi|Burundi|
kh|Cambodge|
cm|Cameroun|
ca|Canada|
cv|Cap-Vert|Cabo Verde
cl|Chili|
cn|Chine|République populaire de Chine
cy|Chypre|
co|Colombie|
km|Comores|
cg|Congo|Congo-Brazzaville;République du Congo
cd|République démocratique du Congo|RDC;RD Congo;Congo-Kinshasa;Zaïre
kp|Corée du Nord|République populaire démocratique de Corée
kr|Corée du Sud|
cr|Costa Rica|
ci|Côte d'Ivoire|Ivory Coast
hr|Croatie|
cu|Cuba|
dk|Danemark|
dj|Djibouti|
dm|Dominique|
eg|Égypte|
ae|Émirats arabes unis|EAU;Émirats;Emirats arabes
ec|Équateur|
er|Érythrée|
es|Espagne|
sz|Eswatini|Swaziland
ee|Estonie|
us|États-Unis|USA;US;États-Unis d'Amérique;Etats Unis d'Amerique
et|Éthiopie|
fj|Fidji|
fi|Finlande|
fr|France|
ga|Gabon|
gm|Gambie|
ge|Géorgie|
gh|Ghana|
gr|Grèce|
gd|Grenade|
gt|Guatemala|
gn|Guinée|Guinée-Conakry
gq|Guinée équatoriale|
gw|Guinée-Bissau|Guinée Bissao
gy|Guyana|
ht|Haïti|
hn|Honduras|
hu|Hongrie|
in|Inde|
id|Indonésie|
iq|Irak|Iraq
ir|Iran|
ie|Irlande|Eire
is|Islande|
il|Israël|
it|Italie|
jm|Jamaïque|
jp|Japon|
jo|Jordanie|
kz|Kazakhstan|
ke|Kenya|
kg|Kirghizistan|Kirghizstan;Kirghiztan;Kyrgyzstan
ki|Kiribati|
kw|Koweït|
la|Laos|
ls|Lesotho|
lv|Lettonie|
lb|Liban|
lr|Libéria|Liberia
ly|Libye|
li|Liechtenstein|
lt|Lituanie|
lu|Luxembourg|
mk|Macédoine du Nord|Macédoine
mg|Madagascar|
my|Malaisie|
mw|Malawi|
mv|Maldives|
ml|Mali|
mt|Malte|
ma|Maroc|
mh|Îles Marshall|Marshall
mu|Maurice|Île Maurice
mr|Mauritanie|
mx|Mexique|
fm|Micronésie|États fédérés de Micronésie
md|Moldavie|Moldova
mc|Monaco|
mn|Mongolie|
me|Monténégro|
mz|Mozambique|
na|Namibie|
nr|Nauru|
np|Népal|
ni|Nicaragua|
ne|Niger|
ng|Nigeria|Nigéria
no|Norvège|
nz|Nouvelle-Zélande|
om|Oman|
ug|Ouganda|
uz|Ouzbékistan|
pk|Pakistan|
pw|Palaos|Palau
pa|Panama|
pg|Papouasie-Nouvelle-Guinée|Papouasie
py|Paraguay|
nl|Pays-Bas|Hollande
pe|Pérou|
ph|Philippines|
pl|Pologne|
pt|Portugal|
qa|Qatar|Katar
cf|République centrafricaine|Centrafrique;RCA
do|République dominicaine|Dominicaine
cz|Tchéquie|République tchèque;Tchequie;Czechia
ro|Roumanie|
gb|Royaume-Uni|UK;Grande-Bretagne;Angleterre
ru|Russie|Fédération de Russie
rw|Rwanda|
kn|Saint-Christophe-et-Niévès|Saint-Kitts-et-Nevis;Saint Kitts and Nevis
sm|Saint-Marin|
vc|Saint-Vincent-et-les-Grenadines|Saint-Vincent
lc|Sainte-Lucie|
sb|Îles Salomon|Salomon
sv|Salvador|El Salvador
ws|Samoa|
st|Sao Tomé-et-Principe|Sao Tomé;São Tomé-et-Príncipe
sn|Sénégal|
rs|Serbie|
sc|Seychelles|
sl|Sierra Leone|
sg|Singapour|
sk|Slovaquie|
si|Slovénie|
so|Somalie|
sd|Soudan|
ss|Soudan du Sud|
lk|Sri Lanka|Ceylan
se|Suède|
ch|Suisse|
sr|Suriname|Surinam
sy|Syrie|
tj|Tadjikistan|Tajikistan
tz|Tanzanie|
td|Tchad|
th|Thaïlande|
tl|Timor oriental|Timor-Leste;Timor
tg|Togo|
to|Tonga|
tt|Trinité-et-Tobago|Trinidad et Tobago;Trinité
tn|Tunisie|
tm|Turkménistan|
tr|Turquie|Türkiye
tv|Tuvalu|
ua|Ukraine|
uy|Uruguay|
vu|Vanuatu|
ve|Venezuela|
vn|Viêt Nam|Vietnam
ye|Yémen|
zm|Zambie|
zw|Zimbabwe|
va|Vatican|Saint-Siège;Cité du Vatican;État de la Cité du Vatican
ps|Palestine|Territoires palestiniens;État de Palestine
xk|Kosovo|
tw|Taïwan|Formose
`

export const COUNTRIES: readonly Country[] = RAW.trim()
  .split('\n')
  .map((line) => {
    const [code, name, aliases] = line.split('|')
    return { code, name, aliases: aliases ? aliases.split(';') : [] }
  })

/** Tous les libellés normalisés d'un pays (nom puis alias). */
const INDEX: { country: Country; labels: string[] }[] = COUNTRIES.map((country) => ({
  country,
  labels: [country.name, ...country.aliases].map(normalizeAnswer),
}))

export function findCountry(query: string): Country | null {
  const q = normalizeAnswer(query)
  if (q === '') return null
  return INDEX.find((e) => e.labels.includes(q))?.country ?? null
}

export function suggestCountries(prefix: string, limit = 8): Country[] {
  const p = normalizeAnswer(prefix)
  if (p === '') return []
  return INDEX.filter((e) => e.labels.some((l) => l.startsWith(p)))
    .map((e) => e.country)
    .sort((a, b) => a.name.localeCompare(b.name, 'fr'))
    .slice(0, limit)
}

export function flagSourceUrl(code: string): string {
  return `https://flagcdn.com/w1280/${code}.png`
}
