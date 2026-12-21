// What OSM says a building is used for, where its name and kind do not tell us (building=* and amenity=* tags
// from the Overpass cache in scripts/.cache, Dec 2026). Ids are OSM way ids in base 36 (_ = relation).
// a apartments or flats, s shop or restaurant, c clinic or hospital, o offices, g garage, shed or plant, m music school.
const RAW: Record<string, string> = {
  a: "1sgybo 1sh2ka 1sh2kb 1siaqb 1siaqj 1siaqm 2z0bfk 3eauoj 3gdm24 42vlp2 4vm6d0 5ryudq 725eip 725eiq 725eir 725eis 725eit 725eiu 725eiv 725eiw 72d4i2 785pt0 7b0wk5 7b0wk6 7b0wk7 7b0wk8 7b0wk9 7b0wka 7b0wkb 7b0wkc 7b0wkd 7h6cj0 7m01p7 7m01pc 89yph9 8mntgs 8sf7hc 8sf7hg 8sf7hh 8sf7hj 8sf7hk 8torpq adgxpx adgxpy bupjge c75kgs duw8ls e6qrh1 eyrbuu fx6x2a g69yvz g74n6x g74tny g83d8c g8bzex g8bzey g8bzez g8bzf0 g8bzf1 g8bzgq g8c3at g8c3ik g8c3il g8c3im g8c3in g8c3io g8c3u8 g8c3u9 g8l9ja g8lie9 g8liea g8lieb g8liec g8lj8q g8lj8r g8lj8s g8lj8u g8lj8v g8lj8w g8llls g9orse ga9hsm ga9hsn ga9hso ga9hsp ga9hsq ga9hsr ga9hss ga9hst ga9hsu ga9hsv ga9hsw ga9hsx ga9hsy ga9hsz ga9ht0 ga9ht6 ga9ht7 ga9ht8 ga9ht9 ga9hta ga9htb ga9htc ga9htd ga9hte ga9htf ga9j5v ga9j5w ga9jjc ga9jjd ga9jje ga9jjf ga9jjg ga9jjh ga9jji ga9jjj ga9k0g ga9ljf ga9ljg ga9ljh ga9lji ga9ljj ga9ljk ga9ljl ga9ljm ga9ljn ga9ljo ga9ljq ga9mgw ga9mgx ga9mgy ga9mh0 ga9mh1 ga9mh2 ga9o1g ga9o1h ga9o1i ga9o1j ga9o1k ga9o1l ga9o1m ga9o1n ga9o1o ga9p7r gatl26 gatmc6 gb3oif gb3oil gcr1wx gcr1wy gcr1wz gcr1x0 gcr1x1 gcr1x2 gcr1x3 gef439 gef43a gef43d gef43e gef43f gef8mj gef8mk gef8ml gef8mm gef8mn gef8mo gef8mp gef8mq gef8mr gef8ms gef8mt gef8mv gef8mx gef8my gef8n0 gef8n2 gef8n4 gef8n7 gef8n8 gef8n9 gefrkl gefrkn gefrko gefrkq gefrks gefrku gefrkw gefrkx geftce gefyfn geg1pi geg1pj geg1pk geg1pm geg2fe geqfjj geqfjk geqfjl geqfjm geqfjn geqfjq geqfjr geqfjs geqfjt geqfju geqfjw geqfjx geqfk0 geqfk1 geqfk2 geqfk3 geqfk4 geqfk5 geqgu1 geszmx guqce9 hso03y jt3lja jt3ljb jt3ljd jt3ljf jt3ljg jt408y kdzkxp kikb51 kike32 m8vqvi mh83cm mh83cn mh83ct _b6nii",
  s: "1siaqe 1tbymz 1tbyn5 1tcogk 2w367z 2w3680 3m0znh 7h31fj 7m01p8 8sf7gw 8sf7gx 8sf7h4 8sf7h5 8sf7h6 8sf7h9 8sf7ha 8sf7hb 8sf7he 8sf7hf 8sf7hi 8sf7hl 8sf7hm 8sf7hn 8sf7ho 8sf7hp 8sf7hs g6cpko g6mzv6 g8c9vi ga9ht1 ga9ht2 ga9j5u _4d5jy",
  g: "1sr12a 1sr12d 6walhx 7gmtth g83yjf g8bvjh g8lj8y gbvsiw gbvsix gdsl61 gfoc99 jt4091 nhjaep puyuak",
  o: "1t4pdb 8mntgu 8mntgw g8lk98",
  c: "3lf5eo 40kuve 5ryuds 71us1h 71us1i 71vtsi 7h31fl aqr6uv fmo4nh g847wk gatn1z gbj8bh gbj8kt gfo9uj gfo9uk gfo9un _x3tf _1z11s _7vqyf",
  m: "7iby0x 7iby0y",
};
const USE = new Map<string, string>();
for (const [k, v] of Object.entries(RAW)) for (const id of v.split(" ")) USE.set(id[0] === "_" ? "r" + parseInt(id.slice(1), 36) : "w" + parseInt(id, 36), k);
/** The OSM use code of a building id, or "". */
export const osmUse = (id: string) => USE.get(id) ?? "";
