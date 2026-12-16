import type { SeedPolitician } from './types'

const p = (wiki: string, name?: string): SeedPolitician => (name ? { wiki, name } : { wiki })
const fr = (wiki: string, name?: string): SeedPolitician => ({ ...p(wiki, name), fr: true })

/** Décédés (titre Wikipédia), pour que le Swap Face les écarte : les entrées manuelles n'ont pas de fiche Wikidata. */
const DEAD = new Set([
  "Valéry Giscard d'Estaing", 'Jacques Chirac', 'François Mitterrand', 'Georges Pompidou', 'Charles de Gaulle', 'Jean-Marie Le Pen',
  'Simone Veil', 'Bernard Tapie', 'Robert Badinter', 'Jimmy Carter', 'Richard Nixon', 'John F. Kennedy', 'Ronald Reagan',
  'George H. W. Bush', 'Colin Powell', 'Henry Kissinger', 'Helmut Kohl', 'Margaret Thatcher', 'Silvio Berlusconi', 'Václav Havel',
  'Boris Eltsine', 'Mikhaïl Gorbatchev', 'Alexeï Navalny', 'Elizabeth II', 'Diana Spencer', 'Shinzō Abe', 'Hugo Chávez',
  'Yasser Arafat', 'Mouammar Kadhafi', 'Saddam Hussein', 'Hosni Moubarak', 'Abdelaziz Bouteflika', 'Robert Mugabe', 'Kofi Annan',
  'François (pape)', 'Benoît XVI', 'Jean-Paul II',
])

/**
 * Politiques récents très connus en France (Mémoire, catégorie « Politique »). Complète la requête Wikidata,
 * qui expire sur les politiques nés après 1950. Un titre introuvable est simplement ignoré à la construction.
 */
const LIST: SeedPolitician[] = [
  // France
  fr('Nicolas Sarkozy'), fr('François Hollande'), fr('Emmanuel Macron'), fr('Jacques Chirac'), fr('François Mitterrand'), fr("Valéry Giscard d'Estaing"),
  fr('Georges Pompidou'), fr('Charles de Gaulle'), fr('Marine Le Pen'), fr('Jean-Marie Le Pen'), fr('Jean-Luc Mélenchon'), fr('Édouard Philippe'),
  fr('Gabriel Attal'), fr('Jordan Bardella'), fr('Éric Zemmour'), fr('Ségolène Royal'), fr('Christiane Taubira'), fr('Simone Veil'),
  fr('Dominique de Villepin'), fr('Lionel Jospin'), fr('Rachida Dati'), fr('Anne Hidalgo'), fr('Valérie Pécresse'), fr('Élisabeth Borne'),
  fr('Michel Barnier'), fr('François Bayrou'), fr('Gérald Darmanin'), fr('Bruno Le Maire'), fr('Laurent Fabius'), fr('Jean Castex'),
  fr('Manuel Valls'), fr('Arnaud Montebourg'), fr('Bernard Tapie'), fr('Alain Juppé'), fr('François Fillon'), fr('Jack Lang'),
  fr('Robert Badinter'), fr('Martine Aubry'), fr('Dominique Strauss-Kahn'), fr('Christine Lagarde'), fr('Brigitte Macron'),
  // États-Unis
  p('Barack Obama'), p('Michelle Obama'), p('Joe Biden'), p('Donald Trump'), p('Kamala Harris'), p('Hillary Clinton'), p('Bill Clinton'),
  p('George W. Bush'), p('George H. W. Bush'), p('Jimmy Carter'), p('Richard Nixon'), p('John F. Kennedy'), p('Ronald Reagan'),
  p('Bernie Sanders'), p('Alexandria Ocasio-Cortez'), p('Nancy Pelosi'), p('Mike Pence'), p('Condoleezza Rice'), p('Colin Powell'),
  p('Henry Kissinger'), p('JD Vance'),
  // Europe
  p('Angela Merkel'), p('Olaf Scholz'), p('Helmut Kohl'), p('Gerhard Schröder'), p('Ursula von der Leyen'), p('Margaret Thatcher'),
  p('Tony Blair'), p('Gordon Brown'), p('David Cameron'), p('Theresa May'), p('Boris Johnson'), p('Rishi Sunak'), p('Keir Starmer'),
  p('Silvio Berlusconi'), p('Giorgia Meloni'), p('Mario Draghi'), p('Pedro Sánchez'), p('Viktor Orbán'), p('Alexis Tsipras'),
  p('Lech Wałęsa'), p('Václav Havel'), p('Volodymyr Zelensky'), p('Vladimir Poutine'), p('Dmitri Medvedev'), p('Boris Eltsine'),
  p('Mikhaïl Gorbatchev'), p('Alexeï Navalny'), p('Alexandre Loukachenko'), p('Recep Tayyip Erdoğan'),
  p('Charles III (roi du Royaume-Uni)', 'Charles III'), p('Elizabeth II'), p('William de Galles', 'Prince William'),
  p('Catherine (princesse de Galles)', 'Kate Middleton'), p('Diana Spencer', 'Lady Diana'), p('Harry de Sussex', 'Prince Harry'),
  // Monde
  p('Xi Jinping'), p('Kim Jong-un'), p('Narendra Modi'), p('Shinzō Abe'), p('Justin Trudeau'), p('Jacinda Ardern'),
  p('Luiz Inácio Lula da Silva', 'Lula'), p('Jair Bolsonaro'), p('Javier Milei'), p('Hugo Chávez'), p('Nicolás Maduro'), p('Evo Morales'),
  p('Benyamin Netanyahou'), p('Mahmoud Abbas'), p('Yasser Arafat'), p('Bachar el-Assad'), p('Mouammar Kadhafi'), p('Saddam Hussein'),
  p('Ali Khamenei'), p('Mahmoud Ahmadinejad'), p('Mohammed ben Salmane'), p('Abdel Fattah al-Sissi'), p('Hosni Moubarak'),
  p('Mohammed VI (roi du Maroc)', 'Mohammed VI'), p('Abdelaziz Bouteflika'), p('Paul Kagame'), p('Paul Biya'), p('Alassane Ouattara'),
  p('Cyril Ramaphosa'), p('Robert Mugabe'), p('Kofi Annan'), p('Ban Ki-moon'), p('António Guterres'),
  p('Greta Thunberg'), p('Malala Yousafzai'), p('Tenzin Gyatso', 'Dalaï-lama'), p('François (pape)', 'Pape François'),
  p('Benoît XVI'), p('Jean-Paul II'),
]

export const POLITICIANS: SeedPolitician[] = LIST.map((x) => (DEAD.has(x.wiki) ? { ...x, dead: true } : x))
