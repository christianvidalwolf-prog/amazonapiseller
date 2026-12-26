// Contenido corregido de la familia de huchas de cerámica 3149xxDCI (caso 2026-12-26).
// Medidas reales facilitadas por el usuario (largo x ancho x alto, cm). Amazon tenía 45x24x46 cm en todas.
export type Localized = { title: string; bullets: string[]; description: string; keywords: string };
export type Hucha = { dims: [number, number, number]; esFixes: Array<[string, string]>; DE?: Localized; FR?: Localized; IT?: Localized };

export const HUCHAS: Record<string, Hucha> = {
  "314901DCI": {
    dims: [10.8, 10.6, 13.9],
    esFixes: [["pieza llamativa para estanterías", "pieza compacta para estanterías"], ["es una figura de presencia notable que", "es una figura compacta que"]],
    DE: {
      title: "Spardose Hund aus Keramik, 10,8 x 10,6 x 13,9 cm, Grau und Weiß",
      bullets: [
        "Spardose in Form eines sitzenden Hundes, die jedem Raum im Zuhause eine sympathische, dekorative Note verleiht.",
        "Aus Keramik mit glänzender Oberfläche und Details in Grau und Weiß, die seinen freundlichen Ausdruck betonen.",
        "Einwurfschlitz oben für Münzen, um das Sparen anschaulich und einfach zu fördern.",
        "Maße 10,8 x 10,6 x 13,9 cm: ein kompaktes Stück für Regale, Schreibtische oder den Flur.",
        "Dekorativ und praktisch zugleich, ein schönes Geschenk für Tierliebhaber.",
      ],
      description: "Spardose in Form eines sitzenden Hundes – ein dekoratives und praktisches Stück, das den Charme einer Tierfigur mit einem Behälter für Münzen verbindet. Die glänzende Oberfläche in Grau und Weiß und die Gesichtsdetails verleihen ihr ein freundliches Aussehen, das in Schlafzimmer, Wohnzimmer, Flur oder Arbeitszimmer passt. Durch den Schlitz oben lassen sich Münzen einfach einwerfen, sodass das Sparen sichtbar bleibt. Mit 10,8 x 10,6 x 13,9 cm ist sie eine kompakte Figur, die auch als reines Dekoobjekt dient. Ein originelles Geschenk für Hundefreunde oder alle, die eine besondere Spardose suchen.",
      keywords: "sparschwein hund keramik spardose hundefigur welpe muenzen sparen geld geschenk kinder geburtstag deko kinderzimmer schreibtisch regal flur sammlung figur skulptur tierliebhaber grau weiss",
    },
    FR: {
      title: "Tirelire Chien en Céramique 10,8 x 10,6 x 13,9 cm Gris et Blanc",
      bullets: [
        "Tirelire en forme de chien assis qui apporte une touche sympathique et décorative à toutes les pièces de la maison.",
        "Fabriquée en céramique au fini brillant, avec des détails gris et blancs qui soulignent son expression amicale.",
        "Fente sur le dessus pour déposer les pièces et encourager l'habitude d'épargner de façon simple et visible.",
        "Dimensions de 10,8 x 10,6 x 13,9 cm : une pièce compacte pour étagères, bureaux ou entrées.",
        "À la fois décorative et pratique, c'est une belle idée cadeau pour les amoureux des animaux.",
      ],
      description: "Tirelire en forme de chien assis, un objet décoratif et pratique qui associe le charme d'une figurine animale à l'utilité d'un récipient pour les pièces. Son fini brillant gris et blanc et les détails du visage lui donnent un air amical qui s'intègre dans une chambre, un salon, une entrée ou un bureau. La fente sur le dessus permet de déposer facilement les pièces et de garder une épargne visible. Avec ses dimensions de 10,8 x 10,6 x 13,9 cm, c'est une figurine compacte qui peut aussi servir d'objet décoratif. Un cadeau original pour les amateurs de chiens ou pour ceux qui cherchent une tirelire différente.",
      keywords: "tirelire chien ceramique chiot figurine animal pieces epargne argent cadeau enfant anniversaire decoration chambre bureau etagere entree collection sculpture gris blanc",
    },
    IT: {
      title: "Salvadanaio Cane in Ceramica 10,8 x 10,6 x 13,9 cm Grigio e Bianco",
      bullets: [
        "Salvadanaio a forma di cane seduto che dona un tocco simpatico e decorativo a ogni ambiente della casa.",
        "Realizzato in ceramica con finitura lucida e dettagli grigi e bianchi che ne risaltano l'espressione amichevole.",
        "Fessura superiore per inserire le monete e incoraggiare l'abitudine al risparmio in modo semplice e visibile.",
        "Misure di 10,8 x 10,6 x 13,9 cm: un oggetto compatto per mensole, scrivanie o ingressi.",
        "Decorativo e funzionale insieme, è un'ottima idea regalo per chi ama gli animali.",
      ],
      description: "Salvadanaio a forma di cane seduto, un oggetto decorativo e funzionale che unisce il fascino di una figura animale all'utilità di un contenitore per monete. La finitura lucida nei toni grigio e bianco e i dettagli del muso gli conferiscono un aspetto amichevole, adatto a camere, soggiorni, ingressi o scrivanie. La fessura superiore permette di inserire le monete con facilità, mantenendo il risparmio sempre visibile. Con misure di 10,8 x 10,6 x 13,9 cm, è una figura compatta che può essere usata anche come semplice soprammobile. Un regalo originale per gli appassionati di cani o per chi cerca un salvadanaio diverso dal solito.",
      keywords: "salvadanaio cane ceramica cagnolino cucciolo figura animale monete risparmio soldi regalo bambini compleanno decorazione cameretta scrivania mensola ingresso collezione grigio bianco",
    },
  },
  "314903DCI": {
    dims: [10.5, 9.8, 13.9],
    esFixes: [["la convierten en una pieza visible y decorativa", "la convierten en una pieza compacta y decorativa"]],
    DE: {
      title: "Spardose Katze aus Keramik, 10,5 x 9,8 x 13,9 cm, Deko-Spardose Beige",
      bullets: [
        "Spardose in Form einer sitzenden Katze mit geschlossenen Augen und Lächeln – ein praktisches Dekostück, das jeden Raum liebevoll schmückt.",
        "Aus Keramik mit glänzender Oberfläche in Beige und Weiß, robust für den täglichen Gebrauch zu Hause.",
        "Mit Einwurfschlitz oben für Münzen und Scheine, ideal, um Kinder und Erwachsene ans Sparen zu gewöhnen.",
        "Mit 10,5 x 9,8 x 13,9 cm ist sie ein kompaktes, dekoratives Stück für Regale, Schreibtische oder Nachttische.",
        "In einer Kartonschachtel geliefert und damit ein originelles Geschenk zum Geburtstag oder zu besonderen Anlässen.",
      ],
      description: "Diese Spardose in Katzenform verbindet ein liebenswertes Design mit praktischem Nutzen. Sie besteht aus Keramik mit glänzender Oberfläche in Beige und Weiß, die das Fell einer Katze nachahmt, mit Details wie geschlossenen Augen, Lächeln und Schnurrhaaren. Mit 10,5 x 9,8 x 13,9 cm passt sie auf ein Regal, einen Schreibtisch oder einen Nachttisch, wo sie dekoriert und zugleich Münzen und Scheine aufbewahrt. Der Schlitz oben erleichtert das tägliche Sparen. Sie wird in einer Kartonschachtel geliefert und ist daher auch ein praktisches, originelles Geschenk für Katzenliebhaber oder um das Sparen zu lernen.",
      keywords: "sparschwein katze keramik spardose katzenfigur kaetzchen muenzen geldscheine sparen geschenk geburtstag weihnachten kinder deko schlafzimmer wohnzimmer regal schreibtisch figur sammlung beige",
    },
    FR: {
      title: "Tirelire Chat en Céramique 10,5 x 9,8 x 13,9 cm, Tirelire Décorative Beige",
      bullets: [
        "Tirelire en forme de chat assis aux yeux fermés et souriant, un objet décoratif et pratique qui apporte de la tendresse à toute la maison.",
        "Fabriquée en céramique au fini brillant dans des tons beige et blanc, résistante pour un usage quotidien à la maison.",
        "Fente sur le dessus pour glisser pièces et billets, idéale pour donner l'habitude d'épargner aux enfants comme aux adultes.",
        "Avec ses dimensions de 10,5 x 9,8 x 13,9 cm, c'est une pièce compacte et décorative pour étagères, bureaux ou tables de chevet.",
        "Livrée dans une boîte en carton, c'est une idée originale à offrir pour un anniversaire ou une fête.",
      ],
      description: "Cette tirelire en forme de chat associe un design adorable et une vraie utilité. En céramique au fini brillant, elle arbore des tons beige et blanc qui imitent le pelage d'un félin, avec des détails comme les yeux fermés, le sourire et les moustaches. Ses dimensions de 10,5 x 9,8 x 13,9 cm permettent de la poser sur une étagère, un bureau ou une table de chevet, où elle décore tout en gardant pièces et billets. La fente sur le dessus facilite l'épargne quotidienne. Livrée dans une boîte en carton, c'est aussi un cadeau pratique et original pour les amoureux des chats ou pour apprendre à économiser.",
      keywords: "tirelire chat ceramique chaton figurine felin pieces billets epargne argent cadeau anniversaire noel enfant decoration chambre salon etagere bureau collection beige",
    },
    IT: {
      title: "Salvadanaio Gatto in Ceramica 10,5 x 9,8 x 13,9 cm, Decorativo Beige",
      bullets: [
        "Salvadanaio a forma di gatto seduto con occhi chiusi e sorriso, un oggetto decorativo e funzionale che porta tenerezza in ogni ambiente.",
        "Realizzato in ceramica con finitura lucida nei toni beige e bianco, resistente per l'uso quotidiano in casa.",
        "Fessura superiore per inserire monete e banconote, ideale per abituare al risparmio bambini e adulti.",
        "Con misure di 10,5 x 9,8 x 13,9 cm è un oggetto compatto e decorativo per mensole, scrivanie o comodini.",
        "Presentato in una scatola di cartone, è un'idea regalo originale per compleanni o ricorrenze.",
      ],
      description: "Questo salvadanaio a forma di gatto unisce un design adorabile e una funzione pratica. Realizzato in ceramica con finitura lucida, presenta toni beige e bianco che imitano il pelo di un felino, con dettagli come occhi chiusi, sorriso e baffi. Le sue misure di 10,5 x 9,8 x 13,9 cm lo rendono adatto a una mensola, una scrivania o un comodino, dove decora e allo stesso tempo custodisce monete e banconote. La fessura superiore facilita il risparmio quotidiano. Viene fornito in una scatola di cartone, quindi è anche un regalo pratico e originale per chi ama i gatti o per imparare a risparmiare.",
      keywords: "salvadanaio gatto ceramica gattino figura felino monete banconote risparmio soldi regalo compleanno natale bambini decorazione camera soggiorno mensola scrivania collezione beige",
    },
  },
  "314904DCI": {
    dims: [11.3, 9.4, 13.8],
    esFixes: [["pieza visible y llamativa sobre", "pieza compacta y llamativa sobre"], ["es una figura estable y visible", "es una figura estable y compacta"]],
    DE: {
      title: "Spardose Panda aus Keramik, 11,3 x 9,4 x 13,8 cm, Weiß und Schwarz",
      bullets: [
        "Spardose in Pandaform, die das Sparen mit einem dekorativen Design für jeden Raum verbindet.",
        "Mit Einwurfschlitz oben, um Münzen einfach einzuwerfen und das Geld geordnet aufzubewahren.",
        "Glänzende Oberfläche in Weiß und Schwarz, die die Züge des Pandas hervorhebt und leicht zu reinigen ist.",
        "Maße 11,3 x 9,4 x 13,8 cm: ein kompaktes, auffälliges Stück für Regale oder Nachttische.",
        "390 g Gewicht und ein stabiler Boden sorgen für sicheren Stand auf ebenen Flächen.",
      ],
      description: "Spardose in Pandaform – ein dekoratives und praktisches Stück zum Aufbewahren von Münzen. Das Design in Weiß und Schwarz mit glänzender Oberfläche hebt die Züge des Tieres hervor und macht sie zum Blickfang in Schlafzimmer, Wohnzimmer oder Arbeitszimmer. Über den Schlitz oben lassen sich Münzen einfach einwerfen. Mit 11,3 x 9,4 x 13,8 cm und 390 g ist sie eine stabile, kompakte Figur, die der Einrichtung eine originelle Note gibt. Ideal als Geschenk für Tierliebhaber oder um das Sparen zu fördern.",
      keywords: "sparschwein panda keramik spardose pandabaer baer figur muenzen sparen geschenk geburtstag taufe kommunion weihnachten kinder deko kinderzimmer schreibtisch regal sammlung schwarz weiss",
    },
    FR: {
      title: "Tirelire Panda en Céramique 11,3 x 9,4 x 13,8 cm Blanc et Noir",
      bullets: [
        "Tirelire en forme de panda qui associe l'épargne à un design décoratif pour toutes les pièces.",
        "Fente sur le dessus pour déposer facilement les pièces et garder l'argent bien rangé.",
        "Fini brillant blanc et noir qui met en valeur les traits du panda et facilite le nettoyage.",
        "Dimensions de 11,3 x 9,4 x 13,8 cm : une pièce compacte et remarquée sur une étagère ou une table de chevet.",
        "Poids de 390 g et base stable pour bien tenir sur les surfaces planes sans basculer.",
      ],
      description: "Tirelire en forme de panda, un objet décoratif et pratique pour garder les pièces. Son design blanc et noir au fini brillant souligne les traits de l'animal et en fait un objet remarqué dans une chambre, un salon ou un bureau. La fente sur le dessus permet de déposer les pièces facilement. Avec ses dimensions de 11,3 x 9,4 x 13,8 cm et son poids de 390 g, c'est une figurine stable et compacte qui apporte une touche originale à la décoration. Idéale comme cadeau pour les amoureux des animaux ou pour encourager l'épargne.",
      keywords: "tirelire panda ceramique ours figurine animal pieces epargne argent cadeau anniversaire bapteme communion noel enfant decoration chambre bureau etagere collection noir blanc",
    },
    IT: {
      title: "Salvadanaio Panda in Ceramica 11,3 x 9,4 x 13,8 cm Bianco e Nero",
      bullets: [
        "Salvadanaio a forma di panda che unisce la funzione di risparmio a un design decorativo per ogni ambiente.",
        "Dotato di fessura superiore per inserire le monete con facilità e tenere il denaro in ordine.",
        "Finitura lucida bianca e nera che mette in risalto i tratti del panda ed è facile da pulire.",
        "Misure di 11,3 x 9,4 x 13,8 cm: un oggetto compatto e d'effetto su mensole o comodini.",
        "Peso di 390 g e base stabile per restare saldo sulle superfici piane senza ribaltarsi.",
      ],
      description: "Salvadanaio a forma di panda, un oggetto decorativo e funzionale per conservare le monete. Il design bianco e nero con finitura lucida mette in risalto i tratti dell'animale e lo rende un oggetto d'effetto per camere, soggiorni o scrivanie. La fessura superiore permette di inserire le monete con facilità. Con misure di 11,3 x 9,4 x 13,8 cm e un peso di 390 g, è una figura stabile e compatta che aggiunge un tocco originale all'arredamento. Ideale come regalo per chi ama gli animali o per incoraggiare il risparmio.",
      keywords: "salvadanaio panda ceramica orso figura animale monete risparmio soldi regalo compleanno battesimo comunione natale bambini decorazione cameretta scrivania mensola collezione nero bianco",
    },
  },
  "314905DCI": {
    dims: [10.7, 10.3, 14.6],
    esFixes: [["un tamaño visible que permite", "un tamaño compacto que permite"], ["pieza visible y ligera", "pieza compacta y ligera"]],
    DE: {
      title: "Spardose Koala aus Keramik, 10,7 x 10,3 x 14,6 cm, Grau",
      bullets: [
        "Dekorative Spardose in Koalaform, ideal, um Kinder und Erwachsene auf unterhaltsame Weise ans Sparen zu gewöhnen.",
        "Mit Einwurfschlitz oben für Münzen und Scheine, für das tägliche Sparen ohne Aufwand.",
        "Das Koala-Design in Grau und Weiß mit glänzender Oberfläche verleiht jedem Raum eine originelle Note.",
        "Aus robusten Materialien, die die Figur stabil auf ebenen Flächen wie Tischen, Regalen oder Schreibtischen halten.",
        "Maße 10,7 x 10,3 x 14,6 cm und 390 g Gewicht: eine kompakte Größe als dekoratives und praktisches Element.",
      ],
      description: "Spardose in Koalaform, die dekoratives Design und Funktion für das tägliche Sparen verbindet. Die Figur zeigt einen sitzenden Koala mit glänzender Oberfläche in Grau und Weiß und einem Schlitz oben zum Einwerfen von Münzen. Mit 10,7 x 10,3 x 14,6 cm und 390 g ist sie ein kompaktes, leichtes Stück für Tische, Regale oder Schreibtische. Sie eignet sich als Deko im Kinderzimmer, Wohnzimmer oder Arbeitszimmer und dient zugleich zum Aufbewahren von Geld. Das Tierdesign setzt einen originellen Akzent im Zuhause und ist ein praktisches Geschenk für alle, die mit dem Sparen beginnen möchten.",
      keywords: "sparschwein koala keramik spardose koalabaer australien figur muenzen geld sparen kinder geschenk geburtstag weihnachten deko kinderzimmer babyzimmer regal schreibtisch sammlung grau",
    },
    FR: {
      title: "Tirelire Koala en Céramique 10,7 x 10,3 x 14,6 cm Gris",
      bullets: [
        "Tirelire décorative en forme de koala, idéale pour donner l'habitude d'épargner aux enfants comme aux adultes de façon ludique.",
        "Fente sur le dessus pour glisser pièces et billets et faciliter l'épargne quotidienne sans complication.",
        "Son design de koala gris et blanc au fini brillant apporte une touche originale à toutes les pièces de la maison.",
        "Fabriquée dans des matériaux résistants qui maintiennent la figurine stable sur les surfaces planes comme les tables, étagères ou bureaux.",
        "Dimensions de 10,7 x 10,3 x 14,6 cm et poids de 390 g : un format compact, à la fois décoratif et pratique.",
      ],
      description: "Tirelire en forme de koala qui associe design décoratif et utilité pour l'épargne au quotidien. La figurine représente un koala assis au fini brillant gris et blanc, avec une fente sur le dessus pour déposer les pièces. Ses dimensions de 10,7 x 10,3 x 14,6 cm et son poids de 390 g en font une pièce compacte et légère, à poser sur une table, une étagère ou un bureau. Elle décore aussi bien une chambre d'enfant qu'un salon ou un bureau, tout en servant à garder l'argent. Son design animal apporte une touche originale à la maison et en fait un cadeau pratique pour ceux qui veulent commencer à épargner.",
      keywords: "tirelire koala ceramique australie figurine animal pieces argent epargne enfant cadeau anniversaire noel decoration chambre bebe etagere bureau collection gris",
    },
    IT: {
      title: "Salvadanaio Koala in Ceramica 10,7 x 10,3 x 14,6 cm Grigio",
      bullets: [
        "Salvadanaio decorativo a forma di koala, ideale per abituare al risparmio bambini e adulti in modo divertente.",
        "Dotato di fessura superiore per inserire monete e banconote, per risparmiare ogni giorno senza complicazioni.",
        "Il design del koala nei toni grigio e bianco con finitura lucida dona un tocco originale a ogni ambiente della casa.",
        "Realizzato con materiali resistenti che mantengono la figura stabile su superfici piane come tavoli, mensole o scrivanie.",
        "Misure di 10,7 x 10,3 x 14,6 cm e peso di 390 g: un formato compatto, decorativo e funzionale.",
      ],
      description: "Salvadanaio a forma di koala che unisce design decorativo e funzionalità per il risparmio quotidiano. La figura rappresenta un koala seduto con finitura lucida nei toni grigio e bianco e una fessura superiore per inserire le monete. Le misure di 10,7 x 10,3 x 14,6 cm e il peso di 390 g lo rendono un oggetto compatto e leggero, adatto a tavoli, mensole o scrivanie. Può decorare camerette, soggiorni o studi e allo stesso tempo custodire il denaro. Il suo design animale aggiunge un tocco originale alla casa ed è un regalo pratico per chi vuole iniziare a risparmiare.",
      keywords: "salvadanaio koala ceramica australia figura animale monete soldi risparmio bambini regalo compleanno natale decorazione cameretta neonato mensola scrivania collezione grigio",
    },
  },
  "314906DCI": {
    dims: [10.3, 9.8, 13.8],
    esFixes: [],
    DE: {
      title: "Spardose Bär aus Keramik, 10,3 x 9,8 x 13,8 cm, Deko-Spardose",
      bullets: [
        "Spardose in Form eines sitzenden Bären mit weißem Bauch, die der Zimmerdeko eine liebevolle Note verleiht.",
        "Aus Keramik mit glänzender Oberfläche, die leicht zu reinigen ist und die Gesichtsdetails betont.",
        "Maße 10,3 x 9,8 x 13,8 cm und 390 g Gewicht, ideal für Nachttisch oder Regal.",
        "Bärendesign mit ausgeprägten Augen und Schnauze – Dekoobjekt und Spardose zugleich.",
        "Ideal als Geschenk zur Geburt, zum Geburtstag oder als Andenken für alle, die mit dem Sparen beginnen.",
      ],
      description: "Dekorative Spardose in Form eines sitzenden Bären mit glänzender Oberfläche in Beige und weißem Bauch. Das freundliche Gesicht mit runden Augen und ausgeprägter Schnauze macht sie zu einem Dekostück für Kinderzimmer, Regale oder Schreibtische. Mit 10,3 x 9,8 x 13,8 cm und 390 g lässt sie sich bequem auf stabilen Flächen platzieren. Neben ihrer Funktion als Spardose setzt sie einen liebevollen Akzent im Zuhause und ist ein passendes Geschenk zur Geburt, zum Geburtstag oder für den Start ins Sparen.",
      keywords: "sparschwein baer keramik spardose teddy baerchen figur muenzen sparen geschenk geburt baby geburtstag andenken deko kinderzimmer babyzimmer regal schreibtisch sammlung junge maedchen beige",
    },
    FR: {
      title: "Tirelire Ours en Céramique 10,3 x 9,8 x 13,8 cm, Tirelire Décorative",
      bullets: [
        "Tirelire en forme d'ours assis au ventre blanc qui apporte une touche tendre à la décoration de la chambre.",
        "Fabriquée en céramique au fini brillant, facile à nettoyer, qui met en valeur les détails du visage.",
        "Dimensions de 10,3 x 9,8 x 13,8 cm et poids de 390 g, idéale à poser sur une table de chevet ou une étagère.",
        "Design d'ours aux yeux et au museau bien dessinés, à la fois objet décoratif et tirelire.",
        "Idéale comme cadeau de naissance, d'anniversaire ou souvenir pour ceux qui commencent à mettre leurs pièces de côté.",
      ],
      description: "Tirelire décorative en forme d'ours assis, au fini brillant beige avec un ventre blanc. Son visage amical aux yeux ronds et au museau bien dessiné en fait un objet décoratif pour une chambre d'enfant, une étagère ou un bureau. Ses dimensions de 10,3 x 9,8 x 13,8 cm et son poids de 390 g permettent de la poser facilement sur une surface stable. En plus de sa fonction de tirelire, elle apporte une touche tendre à la décoration et constitue un cadeau adapté pour une naissance, un anniversaire ou pour commencer une petite épargne.",
      keywords: "tirelire ours ceramique ourson nounours figurine pieces epargne cadeau naissance bebe anniversaire souvenir decoration chambre enfant etagere bureau collection garcon fille beige",
    },
    IT: {
      title: "Salvadanaio Orso in Ceramica 10,3 x 9,8 x 13,8 cm, Salvadanaio Decorativo",
      bullets: [
        "Salvadanaio a forma di orso seduto con pancia bianca che aggiunge un tocco tenero all'arredamento della cameretta.",
        "Realizzato in ceramica con finitura lucida, facile da pulire, che esalta i dettagli del muso.",
        "Misure di 10,3 x 9,8 x 13,8 cm e peso di 390 g, adatto da posare su comodino o mensola.",
        "Design dell'orso con occhi e muso ben definiti, oggetto decorativo e salvadanaio allo stesso tempo.",
        "Ideale come regalo per una nascita, un compleanno o come ricordo per chi inizia a mettere da parte le monete.",
      ],
      description: "Salvadanaio decorativo a forma di orso seduto, con finitura lucida beige e pancia bianca. Il muso amichevole con occhi rotondi e naso ben definito lo rende un oggetto decorativo per camerette, mensole o scrivanie. Le misure di 10,3 x 9,8 x 13,8 cm e il peso di 390 g permettono di collocarlo comodamente su superfici stabili. Oltre alla funzione di salvadanaio, aggiunge un tocco tenero all'arredamento ed è un regalo adatto per nascite, compleanni o per iniziare un piccolo risparmio personale.",
      keywords: "salvadanaio orso ceramica orsetto peluche figura monete risparmio regalo nascita neonato compleanno ricordo decorazione cameretta mensola scrivania collezione bambino bambina beige",
    },
  },
  // DE/FR/IT de 314907DCI eran solo oferta (sin item_name ni contenido): se crea el contenido traducido.
  "314907DCI": {
    dims: [12.1, 11.1, 15.1],
    esFixes: [],
    DE: {
      title: "Spardose Axolotl aus Keramik, Rosa, 12,1 x 11,1 x 15,1 cm",
      bullets: [
        "Spardose in Form eines rosa Axolotls mit weißem Bauch, ideal, um Münzen und kleine Scheine ordentlich aufzubewahren.",
        "Mit Einwurfschlitz oben, um Münzen bequem einzuwerfen und das Ersparte im Zimmer immer griffbereit zu haben.",
        "Glänzende Oberfläche und glatte Haptik für ein gepflegtes Aussehen; leicht mit einem weichen Tuch zu reinigen.",
        "Dekorative Figur, die die Funktion einer Spardose mit einem originellen Design für Regale, Schreibtische oder Nachttische verbindet.",
        "In einer Verpackungsschachtel geliefert – eine praktische Geschenkidee zum Geburtstag oder für Sammler.",
      ],
      description: "Spardose in Form eines rosa Axolotls mit weißem Bauch, gedacht zum Aufbewahren von Münzen und kleinen Ersparnissen. Durch den Schlitz oben lassen sich Münzen leicht einwerfen, und die glänzende, glatte Oberfläche verleiht ihr ein gepflegtes, angenehmes Aussehen. Neben ihrer Funktion als Spardose setzt die dekorative Figur einen originellen Akzent in Zimmern, auf Schreibtischen, Regalen oder Nachttischen. Sie wird in einer Verpackungsschachtel geliefert und ist daher auch ein praktisches Geschenk zum Geburtstag oder für alle, die Tierfiguren sammeln. Maße: 12,1 x 11,1 x 15,1 cm, Gewicht: 0,39 kg.",
      keywords: "sparschwein axolotl keramik spardose rosa schwanzlurch mexiko wassertier figur muenzen sparen geschenk geburtstag kinder deko kinderzimmer schreibtisch regal sammlung lustig niedlich",
    },
    FR: {
      title: "Tirelire Axolotl en Céramique Rose 12,1 x 11,1 x 15,1 cm",
      bullets: [
        "Tirelire en forme d'axolotl rose au ventre blanc, idéale pour ranger pièces et petits billets de façon ordonnée.",
        "Fente sur le dessus pour glisser facilement les pièces et garder ses économies toujours à portée de main dans la chambre.",
        "Fini brillant et surface lisse pour un aspect soigné, faciles à nettoyer avec un chiffon doux.",
        "Figurine décorative qui associe la fonction de tirelire à un design original pour étagères, bureaux ou tables de chevet.",
        "Livrée dans une boîte, c'est une idée cadeau pratique pour un anniversaire ou pour les collectionneurs.",
      ],
      description: "Tirelire en forme d'axolotl rose au ventre blanc, conçue pour garder les pièces et les petites économies. Sa fente sur le dessus permet de glisser les pièces facilement, tandis que son fini brillant et sa surface lisse lui donnent un aspect soigné et agréable. En plus de sa fonction de tirelire, cette figurine décorative apporte une touche originale aux chambres, bureaux, étagères ou tables de chevet. Livrée dans une boîte, elle constitue aussi un cadeau pratique pour un anniversaire ou pour ceux qui aiment collectionner les figurines d'animaux. Dimensions : 12,1 x 11,1 x 15,1 cm ; poids : 0,39 kg.",
      keywords: "tirelire axolotl ceramique rose salamandre mexique animal aquatique figurine pieces epargne cadeau anniversaire enfant decoration chambre bureau etagere collection mignon drole",
    },
    IT: {
      title: "Salvadanaio Axolotl in Ceramica Rosa 12,1 x 11,1 x 15,1 cm",
      bullets: [
        "Salvadanaio a forma di axolotl rosa con pancia bianca, ideale per conservare in ordine monete e piccole banconote.",
        "Dotato di fessura superiore per inserire le monete con facilità e tenere i risparmi sempre a portata di mano in camera.",
        "Finitura lucida e superficie liscia per un aspetto curato, facili da pulire con un panno morbido.",
        "Figura decorativa che unisce la funzione di salvadanaio a un design originale per mensole, scrivanie o comodini.",
        "Presentato in una scatola, è un'idea regalo pratica per compleanni o per i collezionisti.",
      ],
      description: "Salvadanaio a forma di axolotl rosa con pancia bianca, pensato per conservare monete e piccoli risparmi. La fessura superiore permette di inserire le monete con facilità, mentre la finitura lucida e la superficie liscia gli conferiscono un aspetto curato e piacevole. Oltre alla funzione di salvadanaio, questa figura decorativa aggiunge un tocco originale a camere, scrivanie, mensole o comodini. Viene fornito in una scatola, quindi è anche un regalo pratico per compleanni o per chi ama collezionare figure di animali. Misure: 12,1 x 11,1 x 15,1 cm; peso: 0,39 kg.",
      keywords: "salvadanaio axolotl ceramica rosa salamandra messico animale acquatico figura monete risparmio regalo compleanno bambini decorazione cameretta scrivania mensola collezione carino",
    },
  },
  "314914DCI": {
    dims: [11.2, 10.6, 15.2],
    esFixes: [["Formato de figura grande de", "Figura compacta de"], ["es una figura de buen tamaño que", "es una figura compacta que"]],
    DE: {
      title: "Spardose Blaues Monster mit einem Auge, 11,2 x 10,6 x 15,2 cm",
      bullets: [
        "Spardose im Design eines blauen, einäugigen Monsters mit gelben Hörnern, die jedem Raum eine lustige Note verleiht.",
        "Mit Einwurfschlitz für Münzen und Scheine, um das tägliche Sparen anschaulich und unterhaltsam zu fördern.",
        "Modellierte Fellstruktur am Körper, die der Figur Relief und Details verleiht und sich von der glatten Oberfläche abhebt.",
        "Kompakte Figur mit 11,2 x 10,6 x 15,2 cm, ideal als Deko auf Schreibtisch, Regal oder Nachttisch.",
        "Mit Einzelverpackung, ideal als Geschenk zum Geburtstag oder zu besonderen Anlässen.",
      ],
      description: "Diese Spardose in Form eines blauen Monsters macht das Sparen zum Vergnügen. Ihr Körper ist mit einem Relief bedeckt, das Fell nachahmt, mit einem großen Auge in der Mitte, offenem Maul mit Zähnen und zwei gelben Hörnern, die ihr ein fantasievolles, originelles Aussehen geben. Mit 11,2 x 10,6 x 15,2 cm ist sie eine kompakte Figur für Schreibtisch, Regal oder Nachttisch und ein Dekodetail voller Persönlichkeit. Über den Schlitz lassen sich Münzen und Scheine einwerfen, sodass sie im Alltag als Spardose dient. Sie wird einzeln verpackt geliefert und ist damit ein auffälliges Geschenk zum Geburtstag oder zu besonderen Anlässen. Ihr lockeres Design passt in Schlafzimmer, Kinder- und Jugendzimmer oder kreative Arbeitsplätze.",
      keywords: "sparschwein monster keramik spardose einaeugig blau hoerner fantasie figur lustig muenzen sparen geschenk geburtstag kinder deko kinderzimmer jugendzimmer schreibtisch regal sammlung kreatur",
    },
    FR: {
      title: "Tirelire Monstre Bleu à Un Œil 11,2 x 10,6 x 15,2 cm",
      bullets: [
        "Tirelire au design de monstre bleu à un seul œil et aux cornes jaunes qui apporte une touche amusante à toutes les pièces.",
        "Fente pour glisser pièces et billets, pour encourager l'épargne quotidienne de façon visible et ludique.",
        "Texture de pelage sculptée sur le corps qui ajoute relief et détail à la figurine, contrastant avec les surfaces lisses.",
        "Figurine compacte de 11,2 x 10,6 x 15,2 cm, idéale sur un bureau, une étagère ou une table de chevet comme objet décoratif.",
        "Livrée dans un emballage individuel, facile à offrir pour un anniversaire ou une fête.",
      ],
      description: "Cette tirelire en forme de monstre bleu transforme l'épargne en un moment amusant. Son corps est couvert d'un relief qui imite le pelage, avec un grand œil central, une bouche ouverte avec des dents et deux cornes jaunes qui lui donnent un air fantastique et original. Avec ses dimensions de 11,2 x 10,6 x 15,2 cm, c'est une figurine compacte à poser sur un bureau, une étagère ou une table de chevet, pour une touche décorative pleine de personnalité. La fente permet de déposer pièces et billets, ce qui en fait une tirelire utile au quotidien. Livrée dans un emballage individuel, c'est un cadeau remarqué pour un anniversaire ou une occasion spéciale. Son design décalé convient aux chambres, chambres d'enfants et d'ados ou espaces de travail créatifs.",
      keywords: "tirelire monstre ceramique cyclope bleu cornes fantastique figurine drole pieces billets epargne cadeau anniversaire enfant decoration chambre ado bureau etagere collection creature",
    },
    IT: {
      title: "Salvadanaio Mostro Blu con Un Occhio 11,2 x 10,6 x 15,2 cm",
      bullets: [
        "Salvadanaio a forma di mostro blu con un solo occhio e corna gialle che aggiunge un tocco divertente a ogni ambiente.",
        "Dotato di fessura per inserire monete e banconote, per incoraggiare il risparmio quotidiano in modo visibile e divertente.",
        "Texture del pelo scolpita sul corpo che aggiunge rilievo e dettaglio alla figura, risaltando sulla superficie liscia.",
        "Figura compatta di 11,2 x 10,6 x 15,2 cm, ideale da collocare su scrivania, mensola o comodino come oggetto decorativo.",
        "Con confezione singola, facile da presentare come regalo per compleanni o feste.",
      ],
      description: "Questo salvadanaio a forma di mostro blu trasforma il risparmio in un'attività divertente. Il corpo è ricoperto da un rilievo che imita il pelo, con un grande occhio centrale, bocca aperta con denti e due corna gialle che gli danno un aspetto fantastico e originale. Con misure di 11,2 x 10,6 x 15,2 cm è una figura compatta da collocare su scrivania, mensola o comodino, per un tocco decorativo pieno di personalità. La fessura permette di inserire monete e banconote, rendendolo un salvadanaio utile ogni giorno. Viene fornito in una confezione singola, quindi è un regalo d'effetto per compleanni o occasioni speciali. Il suo design spiritoso si adatta a camere da letto, camerette, stanze per ragazzi o spazi di lavoro creativi.",
      keywords: "salvadanaio mostro ceramica ciclope blu corna fantasia figura divertente monete banconote risparmio soldi regalo compleanno bambini decorazione cameretta ragazzi scrivania mensola collezione creatura",
    },
  },
};
