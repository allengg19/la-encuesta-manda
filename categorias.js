const categories = [
  {
    "id": "variado",
    "label": "Variado",
    "bank": "¿Qué le pones a un taco al pastor?\nPiña | 38\nSalsa | 23\nLimón | 18\nCebolla | 12\nCilantro | 9\n\n¿Qué haces cuando se va la luz en tu casa?\nPrendo la linterna del celular | 34\nBusco velas | 24\nReviso si los vecinos tienen luz | 18\nDesconecto aparatos | 14\nLe aviso a alguien | 10\n\n¿Qué encuentras en una fiesta infantil en México?\nPiñata | 32\nPastel | 25\nDulces | 19\nGlobos | 14\nBolsitas de recuerdos | 10\n\n¿Qué empacas para un día de playa?\nBloqueador | 38\nToalla | 23\nTraje de baño | 18\nSandalias | 12\nLentes de sol | 9\n\n¿Qué haces cuando tu equipo mete un gol?\nGrito | 32\nAplaudo | 25\nSalto | 19\nAbrazo a alguien | 14\nMando un mensaje | 10\n\n¿Qué adorno pones primero en el árbol de Navidad?\nLuces | 32\nLa estrella | 25\nEsferas | 19\nListón | 14\nGuirnalda | 10"
  },
  {
    "id": "cocina",
    "label": "Comida mexicana",
    "bank": "¿Qué le pones a un taco al pastor?\nPiña | 38\nSalsa | 23\nLimón | 18\nCebolla | 12\nCilantro | 9\n\n¿Qué botana pones en la mesa cuando llegan visitas?\nPapas | 32\nCacahuates | 25\nPalomitas | 19\nChicharrones | 14\nPepino con chile | 10\n\n¿Qué comida mexicana suele picar más de lo que esperabas?\nTacos con salsa | 34\nChilaquiles | 24\nAguachile | 18\nEnchiladas | 14\nPozole con chile | 10\n\n¿Qué antojito comprarías al salir de la escuela?\nElote | 36\nQuesadilla | 25\nTostada | 17\nGordita | 13\nTamal | 9"
  },
  {
    "id": "vida",
    "label": "Vida cotidiana",
    "bank": "¿Qué haces cuando se va la luz en tu casa?\nPrendo la linterna del celular | 34\nBusco velas | 24\nReviso si los vecinos tienen luz | 18\nDesconecto aparatos | 14\nLe aviso a alguien | 10\n\n¿Qué revisas antes de salir de casa?\nLas llaves | 36\nEl celular | 25\nLa cartera | 17\nQue la puerta quede cerrada | 13\nSi dejé algo prendido | 9\n\n¿Qué se te acaba justo cuando más lo necesitas?\nLa batería del celular | 38\nEl papel de baño | 23\nLa gasolina | 18\nLos datos móviles | 12\nEl efectivo | 9\n\n¿Qué haces cuando llegas tarde a una reunión?\nMando un mensaje | 32\nMe disculpo al llegar | 25\nDigo que había tráfico | 19\nEntro en silencio | 14\nPregunto si ya empezaron | 10"
  },
  {
    "id": "fiestas",
    "label": "Fiestas y tradiciones",
    "bank": "¿Qué encuentras en una fiesta infantil en México?\nPiñata | 32\nPastel | 25\nDulces | 19\nGlobos | 14\nBolsitas de recuerdos | 10\n\n¿Qué llevas si te invitan a una carne asada?\nBebidas | 34\nCarne | 24\nBotanas | 18\nTortillas | 14\nSalsa | 10\n\n¿Qué se le pone a una ofrenda de Día de Muertos?\nFotos | 36\nFlores de cempasúchil | 25\nVeladoras | 17\nPan de muerto | 13\nAgua | 9\n\n¿Qué siempre falta justo cuando empieza una fiesta?\nHielo | 38\nVasos | 23\nSillas | 18\nServilletas | 12\nPlatos | 9"
  },
  {
    "id": "viajes",
    "label": "Viajes y vacaciones",
    "bank": "¿Qué empacas para un día de playa?\nBloqueador | 38\nToalla | 23\nTraje de baño | 18\nSandalias | 12\nLentes de sol | 9\n\n¿Qué compras en una parada durante un viaje por carretera?\nAgua | 32\nPapas | 25\nRefresco | 19\nCafé | 14\nGalletas | 10\n\n¿Qué haces primero al llegar a un hotel?\nDejo las maletas | 34\nReviso la habitación | 24\nMe conecto al Wi-Fi | 18\nMe acuesto | 14\nVeo qué hay en el baño | 10\n\n¿Qué puede arruinar un viaje por carretera?\nUna llanta ponchada | 36\nEl tráfico | 25\nQue se descomponga el auto | 17\nPerderse | 13\nLa lluvia | 9"
  },
  {
    "id": "entretenimiento",
    "label": "Entretenimiento y deporte",
    "bank": "¿Qué haces cuando tu equipo mete un gol?\nGrito | 32\nAplaudo | 25\nSalto | 19\nAbrazo a alguien | 14\nMando un mensaje | 10\n\n¿Qué compras para comer mientras ves una película en el cine?\nPalomitas | 34\nNachos | 24\nChocolates | 18\nHot dog | 14\nDulces | 10\n\n¿Qué juego sacas cuando se reúne la familia?\nLotería | 36\nUno | 25\nDominó | 17\nBasta | 13\nJenga | 9\n\n¿Qué hace alguien que se aburre a mitad de una película?\nVe el celular | 38\nSe queda dormido | 23\nVa por comida | 18\nSe sale | 12\nEmpieza a platicar | 9"
  },
  {
    "id": "navidad",
    "label": "Navidad",
    "bank": "¿Qué adorno pones primero en el árbol de Navidad?\nLuces | 32\nLa estrella | 25\nEsferas | 19\nListón | 14\nGuirnalda | 10\n\n¿Qué se sirve en una posada?\nPonche | 34\nTamales | 24\nBuñuelos | 18\nAguinaldos de dulces | 14\nAtole | 10\n\n¿Qué encuentras en la cena de Nochebuena?\nPavo | 36\nEnsalada de manzana | 25\nPierna | 17\nBacalao | 13\nRomeritos | 9\n\n¿Qué regalo compras cuando te tocó alguien que conoces poco?\nChocolates | 38\nUna taza | 23\nUna tarjeta de regalo | 18\nCalcetines | 12\nUna vela | 9"
  }
];

module.exports = categories;
