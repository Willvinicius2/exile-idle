// Coordinates in the 720 × 480 reference plane of each painting.
function region(name,start,points,paths,sites) {
  const edges=paths.flatMap(path=>path.slice(1).map((p,i)=>[path[i],p]));
  return {name,start,points,edges,sites};
}
export const regions={
  wood:region('Vale dos Exilados',0,[
    [117,402],[139,440],[233,427],[262,376],[188,366],[173,319],[126,280],
    [73,274],[46,225],[33,188],[64,151],[158,140],[109,96],[192,96],
    [168,66],[148,33],[177,176],[190,212],[177,245],[243,225],[279,266],
    [337,293],[338,331],[308,350],[349,211],[347,148],[421,189],[460,242],
    [442,275],[420,299],[474,344],[459,387],[480,417],[562,443],[615,418],
    [530,230],[526,184],[563,146],[630,131],[625,106],[649,80],[621,207],
    [606,266],[616,294],[579,335],[511,381],[401,411],[378,393],[117,211],
    [687,240],[689,196],[672,159],[464,154],[445,121],[383,113],[346,78],
    [367,61],[409,98],[426,110],[72,407],[152,253],[540,438],[275,372]
  ],[
    [0,1,2,3,4,5,6,7,8,9,10,11,12],[11,13,14,15],[11,16,17,18,60,6],
    [48,8],[48,11],[48,17],[48,6],[17,19,20,21,22,23,3],[19,24,25],
    [21,24,26,27,28,29,21],[29,30,31,32,33,34],[31,45,44,43,42,35,27],
    [35,36,37,38,39,40],[38,51,50,49,42],[41,42],[41,36],[41,38],[41,50],
    [26,52,53,54,25],[54,55,56],[54,57,58,53],[0,59],[32,46,47],[62,3],[33,61]
  ],{
    0:{label:'Acampamento',clue:'Procure o selo na capela ao norte.'},
    48:{label:'Clareira Sombria',zone:0},24:{label:'Bosque Retorcido',zone:1},
    34:{label:'Cripta do Vale Rubro',zone:2},
    12:{label:'Capela esquecida',key:'seal',reward:'Selo de pedra encontrado · Siga para o arco a nordeste.',clue:'O selo abre o arco a nordeste.'},
    15:{label:'Refúgio do eremita',key:'hermit',gold:65,reward:'+65 de ouro · Tesouro do eremita'},
    59:{label:'Carroça abandonada',key:'cart',orb:'transmutation',reward:'+1 Orbe de Transmutação'},
    47:{label:'Raízes ocas',key:'roots',orb:'regal',gold:45,reward:'+45 de ouro e 1 Orbe Régia'},
    40:{label:'Arco selado',requires:'seal',exit:'vault',arrival:0},
    41:{label:'Pedras antigas',clue:'Uma passagem se esconde no alto, entre as rochas.'},
    56:{label:'Santuário velado',key:'shrine',gold:80,reward:'+80 de ouro · Oferenda perdida'}
  }),
  vault:region('Ossuário de Violeta',0,[
    [104,369],[151,311],[124,265],[128,215],[166,177],[106,91],[214,162],
    [258,121],[302,117],[358,139],[359,81],[433,115],[477,127],[508,160],
    [557,180],[611,96],[590,224],[590,269],[557,312],[616,370],[503,331],
    [480,382],[432,404],[360,393],[279,406],[239,389],[206,334],[360,326],
    [358,185],[201,247],[517,246],[126,247],[590,247]
  ],[
    [0,1,2,31,3,4,5],[4,6,7,8,9,10],[9,11,12,13,14,15],[14,16,32,17,18,19],
    [18,20,21,22,23,24,25,26,1],[23,27],[9,28],[31,29],[32,30]
  ],{
    0:{label:'Retorno ao vale',exit:'wood',arrival:40},
    5:{label:'Relicário oeste',key:'west',orb:'regal',reward:'Runa oeste · +1 Orbe Régia'},
    19:{label:'Relicário leste',key:'east',gold:120,reward:'Runa leste · +120 de ouro'},
    10:{label:'Altar de Violeta',key:'altar',gold:250,orb:'chaos',reward:'+250 de ouro e 1 Orbe do Caos'},
    15:{label:'Câmara do vigia',clue:'As duas runas despertam o altar ao norte.'},
    27:{label:'Ponte partida',key:'bridge',gold:90,reward:'+90 de ouro · Bolsa do vigia'}
  })
};
