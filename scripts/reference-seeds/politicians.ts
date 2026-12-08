import type { SeedPolitician } from './types'

const p = (wiki: string, name?: string): SeedPolitician => (name ? { wiki, name } : { wiki })

/**
 * Politiques récents très connus en France (Mémoire, catégorie « Politique »). Complète la requête Wikidata,
 * qui expire sur les politiques nés après 1950. Un titre introuvable est simplement ignoré à la construction.
 */
export const POLITICIANS: SeedPolitician[] = [
  // France
  p('Nicolas Sarkozy'), p('François Hollande'), p('Emmanuel Macron'), p('Jacques Chirac'), p('François Mitterrand'), p("Valéry Giscard d'Estaing"),
  p('Georges Pompidou'), p('Charles de Gaulle'), p('Marine Le Pen'), p('Jean-Marie Le Pen'), p('Jean-Luc Mélenchon'), p('Édouard Philippe'),
  p('Gabriel Attal'), p('Jordan Bardella'), p('Éric Zemmour'), p('Ségolène Royal'), p('Christiane Taubira'), p('Simone Veil'),
  p('Dominique de Villepin'), p('Lionel Jospin'), p('Rachida Dati'), p('Anne Hidalgo'), p('Valérie Pécresse'), p('Élisabeth Borne'),
  p('Michel Barnier'), p('François Bayrou'), p('Gérald Darmanin'), p('Bruno Le Maire'), p('Laurent Fabius'), p('Jean Castex'),
  p('Manuel Valls'), p('Arnaud Montebourg'), p('Bernard Tapie'), p('Alain Juppé'), p('François Fillon'), p('Jack Lang'),
  p('Robert Badinter'), p('Martine Aubry'), p('Dominique Strauss-Kahn'), p('Christine Lagarde'), p('Brigitte Macron'),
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
