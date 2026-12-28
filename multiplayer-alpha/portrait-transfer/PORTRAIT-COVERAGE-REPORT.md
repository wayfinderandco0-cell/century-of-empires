# Character portrait coverage — saved character batches 1–6

Counts include named roster entries, date-gated historical leadership, consort, court, office and military career references, and research-only government figures, not every proposed future historical character. Frederick II is counted in both military and leadership roles; no duplicate artwork assigned to different identities. “Assigned” means an indexed local artwork exists, not a browser acceptance or authenticated historical likeness.

| Nation | Commanders/admirals | Historical marriage candidates | Opening leaders | Later leadership references | Royal consort references | Royal court references | Historical office references | Historical military career references | Government research | Fictional reserves | Missing | Failed index |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Great Britain | 8/8 | 10/10 | 1/1 | 0/0 | 1/1 | 0/0 | 0/0 | 0/0 | 1/1 | 1/1 | 0 | 0 |
| France | 5/5 | 5/5 | 1/1 | 1/1 | 1/1 | 0/0 | 0/0 | 0/0 | 3/3 | 0/0 | 0 | 0 |
| Prussia | 7/7 | 8/8 | 1/1 | 2/2 | 1/1 | 0/0 | 1/1 | 3/3 | 3/3 | 1/1 | 0 | 0 |
| Austria | 4/4 | 6/6 | 2/2 | 2/2 | 1/1 | 0/0 | 0/0 | 0/0 | 2/2 | 0/0 | 0 | 0 |
| Russia | 6/6 | 5/5 | 1/1 | 1/1 | 1/1 | 0/0 | 0/0 | 0/0 | 1/1 | 0/0 | 0 | 0 |
| Spain | 5/5 | 3/3 | 1/1 | 2/2 | 1/1 | 0/0 | 1/1 | 0/0 | 1/1 | 1/1 | 0 | 0 |
| Ottomans | 2/2 | 3/3 | 1/1 | 3/3 | 0/0 | 2/2 | 1/1 | 0/0 | 1/1 | 1/1 | 0 | 0 |
| Sweden | 2/2 | 3/3 | 1/1 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 1/1 | 0/0 | 0 | 0 |
| Poland | 2/2 | 4/4 | 1/1 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 1/1 | 1/1 | 0 | 0 |
| Netherlands | 2/2 | 6/6 | 1/1 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 1/1 | 1/1 | 0 | 0 |
| Portugal | 2/2 | 4/4 | 1/1 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 1/1 | 1/1 | 0 | 0 |
| Italian States | 2/2 | 3/3 | 6/6 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 1/1 | 1/1 | 0 | 0 |

Total assignments (role records): 175; indexed: 175; missing: 0; failed index: 0.

## Diagnosis and safeguards

- Production bc9e809d served all nine original atlases with HTTP 200 and image/webp. Bytes were identical to the repository decoder output. Visual cross-check against the recovered archive matched all 81 row-major cells. The root problem was missing mappings for most opening characters, not corrupt WebP or 404 responses. Only Rodney of the 12 first opening commanders was mapped before this repair.
- Added generated artwork on a per-identity basis, original illustrations retained. New artwork is not an authenticated likeness or independently verified uniform reconstruction; historical references stay separate as links.
- All 12 opening commanders and all named roster commanders/admirals now have local mappings. Additional royal reserves are explicit fictional illustrations, not borrowed historical likenesses. Dynamically generated later reserve IDs without commissioned artwork remain labeled pending.
- Saved-character batch 1 adds two sourced historical marriage candidates with the existing adult, availability and marriage cutoff gates, and four date-gated historical leadership references. Batch 2 adds Charles IV and Paul I date-gated reference cards. Batch 3 adds five more date-gated rulers (including two interrupted reigns) and two already-married consort reference cards. Batch 4 adds four source-dated consort references for Spain, Prussia, Austria and Russia. Batch 5 adds two Ottoman valide court references and two dated historical government office references; no existing marriage dates, office eligibility, ratings or succession mechanics changed. Batch 6 adds three military career references and Yusuf Ziya Pasha’s second grand vizierate, without adding recruitability or appointment authority. Three remaining original cells are retained as unassigned for historical or contextual reasons. The 13 starting and four later government research officials remain reference only.
- Strategic map remains star-only; fleet stars support the same portrait detail UI.
- All current artwork resides in 20 indexed atlases (180 cells), including the original 81 cells.
- Five originally discussed historical manifests (SW, PL, NL, PT, IT) were not retrievable from saved archives or personal-context search. Existing historical research preserved; new art assigned to the authoritative current roster rather than guessed old sheet cells.
- This is a separate staged branch. Main auto-deploys; do not merge or deploy without review of the exact branch and current campaign-storage state.
- Physical iPhone and production in-game acceptance remain outstanding; use browser QA evidence from the exact branch commit before release.

## Identity coverage

### Great Britain

| Name | Role | Artwork | Status |
|---|---|---|---|
| George Brydges Rodney | admiral | GB_HISTORICAL_01/02 | assigned |
| Horatio Nelson | admiral | GB_HISTORICAL_01/03 | assigned |
| Arthur Wellesley | commander | GB_HISTORICAL_02/04 | assigned |
| John Moore | commander | GB_HISTORICAL_02/06 | assigned |
| Richard Howe | admiral | GB_HISTORICAL_02/07 | assigned |
| John Jervis | admiral | GB_HISTORICAL_02/08 | assigned |
| Cuthbert Collingwood | admiral | GB_HISTORICAL_02/09 | assigned |
| Charles Cornwallis | commander | GB_HISTORICAL_02/05 | assigned |
| Princess Augusta Sophia | marriage candidate | GB_HISTORICAL_02/02 | assigned |
| Elizabeth Chudleigh, Countess of Bristol | marriage candidate | GB_HISTORICAL_01/04 | assigned |
| Princess Elizabeth | marriage candidate | GB_HISTORICAL_02/03 | assigned |
| Prince William Henry | marriage candidate | GB_HISTORICAL_01/06 | assigned |
| Prince Edward Augustus | marriage candidate | GB_HISTORICAL_01/07 | assigned |
| Prince Ernest Augustus | marriage candidate | GB_HISTORICAL_01/08 | assigned |
| George, Prince of Wales | marriage candidate | GB_HISTORICAL_01/09 | assigned |
| Prince Frederick, Duke of York | marriage candidate | RY_HISTORICAL_02/09 | assigned |
| Charlotte, Princess Royal | marriage candidate | RY_HISTORICAL_05/03 | assigned |
| Prince Augustus Frederick | marriage candidate | RY_HISTORICAL_05/04 | assigned |
| George III | opening leadership | GB_HISTORICAL_01/01 | assigned |
| Queen Charlotte of Mecklenburg-Strelitz | royal consort reference | GB_HISTORICAL_02/01 | assigned |
| Frederick North | government research | GOV_HISTORICAL_01/01 | assigned |
| Fictional British reserve commander | fictional military reserve | RY_HISTORICAL_06/09 | assigned |

### France

| Name | Role | Artwork | Status |
|---|---|---|---|
| Comte de Rochambeau | commander | CM_HISTORICAL_01/01 | assigned |
| Napoleon Bonaparte | commander | FR_HISTORICAL_01/04 | assigned |
| Marquis de Lafayette | commander | FR_HISTORICAL_01/06 | assigned |
| Louis-Nicolas Davout | commander | FR_HISTORICAL_01/07 | assigned |
| Michel Ney | commander | FR_HISTORICAL_01/08 | assigned |
| Joséphine de Beauharnais | marriage candidate | FR_HISTORICAL_01/02 | assigned |
| Louis Antoine, Duke of Angoulême | marriage candidate | RY_HISTORICAL_04/02 | assigned |
| Louis Joseph, Prince of Condé | marriage candidate | RY_HISTORICAL_01/05 | assigned |
| Princess Louise Adélaïde of Bourbon | marriage candidate | RY_HISTORICAL_02/05 | assigned |
| Madame Élisabeth | marriage candidate | RY_HISTORICAL_05/05 | assigned |
| Louis XVI | opening leadership | CM_HISTORICAL_03/05 | assigned |
| Louis XVIII | later leadership reference | FR_HISTORICAL_01/05 | assigned |
| Marie Antoinette | royal consort reference | FR_HISTORICAL_01/01 | assigned |
| Charles Gravier, comte de Vergennes | government research | GOV_HISTORICAL_01/02 | assigned |
| Jacques Necker | government research | GOV_HISTORICAL_01/03 | assigned |
| Charles-Maurice de Talleyrand-Périgord | later government research | FR_HISTORICAL_01/09 | assigned |

### Prussia

| Name | Role | Artwork | Status |
|---|---|---|---|
| Frederick the Great | commander | CM_HISTORICAL_01/02 | assigned |
| Charles William Ferdinand, Duke of Brunswick | commander | CM_HISTORICAL_02/03 | assigned |
| Wichard von Möllendorff | commander | CM_HISTORICAL_02/04 | assigned |
| Gebhard von Blücher | commander | PR_HISTORICAL_02/04 | assigned |
| Gerhard von Scharnhorst | commander | PR_HISTORICAL_01/04 | assigned |
| August Neidhardt von Gneisenau | commander | PR_HISTORICAL_01/05 | assigned |
| Ludwig Yorck von Wartenburg | commander | PR_HISTORICAL_01/07 | assigned |
| Princess Wilhelmina of Prussia | marriage candidate | PR_HISTORICAL_02/02 | assigned |
| Prince Augustus of Prussia | marriage candidate | PR_HISTORICAL_02/09 | assigned |
| Elisabeth Christine of Brunswick | marriage candidate | RY_HISTORICAL_02/01 | assigned |
| Princess Friederike Luise of Prussia | marriage candidate | RY_HISTORICAL_02/02 | assigned |
| Prince Louis Ferdinand of Prussia | marriage candidate | PR_HISTORICAL_01/09 | assigned |
| Princess Louise of Prussia | marriage candidate | PR_HISTORICAL_02/01 | assigned |
| Princess Frederica Charlotte of Prussia | marriage candidate | RY_HISTORICAL_05/01 | assigned |
| Prince Louis Charles of Prussia | marriage candidate | RY_HISTORICAL_05/06 | assigned |
| Frederick II | opening leadership | CM_HISTORICAL_01/02 | assigned |
| Frederick William II | later leadership reference | PR_HISTORICAL_01/02 | assigned |
| Frederick William III | later leadership reference | PR_HISTORICAL_01/03 | assigned |
| Queen Louise of Mecklenburg-Strelitz | royal consort reference | PR_HISTORICAL_01/01 | assigned |
| Hermann von Boyen | historical office reference | PR_HISTORICAL_02/06 | assigned |
| Prince Henry of Prussia | historical military reference | PR_HISTORICAL_02/07 | assigned |
| Friedrich Wilhelm von Bülow | historical military reference | PR_HISTORICAL_02/05 | assigned |
| Carl von Clausewitz | historical military reference | PR_HISTORICAL_01/06 | assigned |
| Ewald Friedrich von Hertzberg | government research | GOV_HISTORICAL_01/05 | assigned |
| Karl August von Hardenberg | later government research | PR_HISTORICAL_01/08 | assigned |
| Karl vom Stein zum Altenstein | later government research | PR_HISTORICAL_02/08 | assigned |
| Count of the Prussian Court 1 | fictional royal reserve | RY_HISTORICAL_06/02 | assigned |

### Austria

| Name | Role | Artwork | Status |
|---|---|---|---|
| Ernst von Laudon | commander | CM_HISTORICAL_01/03 | assigned |
| Archduke Charles | commander | CM_HISTORICAL_02/05 | assigned |
| Karl Philipp, Prince of Schwarzenberg | commander | AT_HISTORICAL_01/07 | assigned |
| Karl Mack von Leiberich | commander | AT_HISTORICAL_01/08 | assigned |
| Maria Clementina of Austria | marriage candidate | AT_HISTORICAL_01/01 | assigned |
| Marie Louise of Austria | marriage candidate | AT_HISTORICAL_01/02 | assigned |
| Archduke John of Austria | marriage candidate | AT_HISTORICAL_01/06 | assigned |
| Archduke Maximilian Francis | marriage candidate | RY_HISTORICAL_01/06 | assigned |
| Archduchess Elisabeth of Austria | marriage candidate | RY_HISTORICAL_02/06 | assigned |
| Maria Theresa of Austria | marriage candidate | RY_HISTORICAL_05/07 | assigned |
| Maria Theresa | opening leadership | RY_HISTORICAL_03/06 | assigned |
| Joseph II | opening leadership | RY_HISTORICAL_03/07 | assigned |
| Leopold II | later leadership reference | AT_HISTORICAL_01/04 | assigned |
| Francis of Austria | later leadership reference | AT_HISTORICAL_01/05 | assigned |
| Maria Theresa of Naples and Sicily | royal consort reference | AT_HISTORICAL_01/03 | assigned |
| Wenzel Anton von Kaunitz | government research | GOV_HISTORICAL_01/04 | assigned |
| Klemens Wenzel von Metternich | later government research | AT_HISTORICAL_01/09 | assigned |

### Russia

| Name | Role | Artwork | Status |
|---|---|---|---|
| Alexander Suvorov | commander | CM_HISTORICAL_01/04 | assigned |
| Mikhail Kutuzov | commander | CM_HISTORICAL_02/06 | assigned |
| Grigory Potemkin | commander | RU_HISTORICAL_01/06 | assigned |
| Pyotr Bagration | commander | RU_HISTORICAL_01/07 | assigned |
| Michael Andreas Barclay de Tolly | commander | RU_HISTORICAL_01/08 | assigned |
| Fyodor Ushakov | admiral | RU_HISTORICAL_01/09 | assigned |
| Catherine Pavlovna | marriage candidate | RU_HISTORICAL_01/02 | assigned |
| Maria Pavlovna | marriage candidate | RU_HISTORICAL_01/03 | assigned |
| Princess Yekaterina Dashkova | marriage candidate | RY_HISTORICAL_01/03 | assigned |
| Prince Nikolai Borisovich Yusupov | marriage candidate | RY_HISTORICAL_02/03 | assigned |
| Grand Duke Alexander Pavlovich | marriage candidate | RU_HISTORICAL_01/05 | assigned |
| Catherine II | opening leadership | CM_HISTORICAL_03/06 | assigned |
| Paul I of Russia | later leadership reference | RU_HISTORICAL_01/04 | assigned |
| Elizabeth Alexeievna (Louise of Baden) | royal consort reference | RU_HISTORICAL_01/01 | assigned |
| Nikita Ivanovich Panin | government research | GOV_HISTORICAL_01/06 | assigned |

### Spain

| Name | Role | Artwork | Status |
|---|---|---|---|
| Bernardo de Gálvez | commander | CM_HISTORICAL_01/05 | assigned |
| Federico Gravina | admiral | CM_HISTORICAL_02/07 | assigned |
| Luis de Córdova y Córdova | admiral | ES_HISTORICAL_01/07 | assigned |
| Cosme Damián de Churruca | admiral | ES_HISTORICAL_01/08 | assigned |
| Francisco Javier Castaños | commander | ES_HISTORICAL_01/09 | assigned |
| Infante Antonio Pascual | marriage candidate | RY_HISTORICAL_02/07 | assigned |
| Infante Gabriel of Spain | marriage candidate | RY_HISTORICAL_02/08 | assigned |
| Infanta Carlota Joaquina | marriage candidate | ES_HISTORICAL_01/03 | assigned |
| Charles III | opening leadership | CM_HISTORICAL_03/07 | assigned |
| Charles IV of Spain | later leadership reference | ES_HISTORICAL_01/04 | assigned |
| Ferdinand VII of Spain | later leadership reference | ES_HISTORICAL_01/05 | assigned |
| Maria Luisa of Parma | royal consort reference | ES_HISTORICAL_01/01 | assigned |
| Manuel Godoy | historical office reference | ES_HISTORICAL_01/06 | assigned |
| José Moñino, Count of Floridablanca | government research | GOV_HISTORICAL_01/07 | assigned |
| Countess of the Spanish Court 1 | fictional royal reserve | RY_HISTORICAL_06/03 | assigned |

### Ottomans

| Name | Role | Artwork | Status |
|---|---|---|---|
| Cezayirli Gazi Hasan Pasha | admiral | CM_HISTORICAL_01/06 | assigned |
| Küçük Hüseyin Pasha | admiral | CM_HISTORICAL_02/08 | assigned |
| Esma Sultan (daughter of Abdülhamid I) | marriage candidate | OT_HISTORICAL_01/03 | assigned |
| Hatice Sultan | marriage candidate | RY_HISTORICAL_04/01 | assigned |
| Esma Sultan | marriage candidate | RY_HISTORICAL_01/09 | assigned |
| Abdul Hamid I | opening leadership | RY_HISTORICAL_03/05 | assigned |
| Selim III | later leadership reference | OT_HISTORICAL_01/04 | assigned |
| Mustafa IV | later leadership reference | OT_HISTORICAL_01/05 | assigned |
| Mahmud II | later leadership reference | OT_HISTORICAL_01/06 | assigned |
| Mihrişah Sultan | royal court reference | OT_HISTORICAL_01/02 | assigned |
| Nakşidil Sultan | royal court reference | OT_HISTORICAL_01/01 | assigned |
| Yusuf Ziya Pasha | historical office reference | OT_HISTORICAL_01/09 | assigned |
| Silahdar Seyyid Mehmed Pasha | government research | GOV_HISTORICAL_01/08 | assigned |
| Count of the Ottoman Court 1 | fictional royal reserve | RY_HISTORICAL_06/04 | assigned |

### Sweden

| Name | Role | Artwork | Status |
|---|---|---|---|
| Carl August Ehrensvärd | admiral | CM_HISTORICAL_01/07 | assigned |
| Georg Carl von Döbeln | commander | CM_HISTORICAL_02/09 | assigned |
| Count Axel von Fersen | marriage candidate | RY_HISTORICAL_01/04 | assigned |
| Princess Sophia Albertina of Sweden | marriage candidate | RY_HISTORICAL_03/01 | assigned |
| Crown Prince Gustav Adolf | marriage candidate | RY_HISTORICAL_05/08 | assigned |
| Gustav III | opening leadership | CM_HISTORICAL_03/09 | assigned |
| Ulrik Scheffer | government research | GOV_HISTORICAL_01/09 | assigned |

### Poland

| Name | Role | Artwork | Status |
|---|---|---|---|
| Franciszek Ksawery Branicki | commander | CM_HISTORICAL_01/08 | assigned |
| Tadeusz Kościuszko | commander | CM_HISTORICAL_03/01 | assigned |
| Prince Józef Poniatowski | marriage candidate | RY_HISTORICAL_01/01 | assigned |
| Izabela Lubomirska | marriage candidate | RY_HISTORICAL_04/03 | assigned |
| Jan Potocki | marriage candidate | RY_HISTORICAL_02/04 | assigned |
| Adam Jerzy Czartoryski | marriage candidate | RY_HISTORICAL_04/08 | assigned |
| Stanisław August Poniatowski | opening leadership | RY_HISTORICAL_03/03 | assigned |
| Joachim Chreptowicz | government research | GOV_HISTORICAL_02/01 | assigned |
| Countess of the Polish Court 1 | fictional royal reserve | RY_HISTORICAL_06/05 | assigned |

### Netherlands

| Name | Role | Artwork | Status |
|---|---|---|---|
| Johan Zoutman | admiral | CM_HISTORICAL_01/09 | assigned |
| Jan Willem de Winter | admiral | CM_HISTORICAL_03/02 | assigned |
| Charlotte Sophie, Countess Bentinck | marriage candidate | RY_HISTORICAL_01/07 | assigned |
| Princess Louise of Orange-Nassau | marriage candidate | RY_HISTORICAL_04/04 | assigned |
| Prince Frederick of Orange-Nassau | marriage candidate | RY_HISTORICAL_04/05 | assigned |
| Prince Karl Friedrich Wilhelm of Nassau-Weilburg | marriage candidate | RY_HISTORICAL_04/06 | assigned |
| Princess Wilhelmine Luise of Nassau-Weilburg | marriage candidate | RY_HISTORICAL_04/07 | assigned |
| William Frederick of Orange | marriage candidate | RY_HISTORICAL_05/09 | assigned |
| William V | opening leadership | RY_HISTORICAL_03/04 | assigned |
| Pieter van Bleiswijk | government research | GOV_HISTORICAL_02/02 | assigned |
| Count of the Dutch Court 1 | fictional royal reserve | RY_HISTORICAL_06/06 | assigned |

### Portugal

| Name | Role | Artwork | Status |
|---|---|---|---|
| John Forbes of Skellater | commander | CM_HISTORICAL_02/01 | assigned |
| Gomes Freire de Andrade | commander | CM_HISTORICAL_03/03 | assigned |
| Infanta Maria Benedita | marriage candidate | GOV_HISTORICAL_02/09 | assigned |
| Infanta Maria Ana of Braganza | marriage candidate | RY_HISTORICAL_01/08 | assigned |
| Infanta Mariana Vitória | marriage candidate | RY_HISTORICAL_04/09 | assigned |
| Infante João | marriage candidate | RY_HISTORICAL_06/01 | assigned |
| Maria I | opening leadership | CM_HISTORICAL_03/08 | assigned |
| Martinho de Melo e Castro | government research | GOV_HISTORICAL_02/03 | assigned |
| Count of the Portuguese Court 1 | fictional royal reserve | RY_HISTORICAL_06/07 | assigned |

### Italian States

| Name | Role | Artwork | Status |
|---|---|---|---|
| Michelangelo Alessandro Colli-Marchi | commander | CM_HISTORICAL_02/02 | assigned |
| Giovanni Provera | commander | CM_HISTORICAL_03/04 | assigned |
| Prince Maurizio of Savoy | marriage candidate | RY_HISTORICAL_01/02 | assigned |
| Victor Emmanuel, Duke of Aosta | marriage candidate | RY_HISTORICAL_03/02 | assigned |
| Maria Carolina of Savoy | marriage candidate | RY_HISTORICAL_05/02 | assigned |
| Victor Amadeus III | opening leadership | RY_HISTORICAL_03/08 | assigned |
| Ferdinand IV / III | opening leadership | RY_HISTORICAL_03/09 | assigned |
| Peter Leopold | opening leadership | GOV_HISTORICAL_02/05 | assigned |
| Pius VI | opening leadership | GOV_HISTORICAL_02/06 | assigned |
| Paolo Renier | opening leadership | GOV_HISTORICAL_02/07 | assigned |
| Ercole III d’Este | opening leadership | GOV_HISTORICAL_02/08 | assigned |
| Francesco Maria Gianni | government research | GOV_HISTORICAL_02/04 | assigned |
| Countess of the Italian Court 1 | fictional royal reserve | RY_HISTORICAL_06/08 | assigned |

## Outstanding scope

- Broader previously proposed historical target (387) and national reserve target (108) were not the active roster; exact unrecovered manifests and future commissioned artwork still need review.
- No historical character portrait has been reassigned to an unmatched person.
- Verify image likenesses and uniform chronology before describing the generated assets as historically authentic.
