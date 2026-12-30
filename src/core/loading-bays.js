// Loading kerbs on the left of the directed traffic lane. Several shopfronts
// face pedestrian paths, so leave the final stretch to the driver on foot.
export const kerbs={
  cafe:['Rx_1_3+',-70],bakery:['Rx_1_3+',-19],newsagent:['Rx_1_3+',-50],
  chippy:['Rx_1_3-',-19],market:['Rx_2_1+',45],library:['Rx_2_0-',17],
  housing:['Rx_2_1-',17],townhall:['Rx_2_1-',17],pub:['Rx_0_1-',-108],marina:['Rx_3_3+',135],
  hospiceshop:['Rz_0_1+',27],gym:['Rz_0_1+',-16],cornershop:['Rx_0_3+',-110],
  hospital:['Rx_3_1+',135],vet:['Rx_2_3+',73],supermarket:['Rx_2_3+',25],
  boutique:['Rx_1_3+',-28],outfitters:['Rx_0_3+',-116],lifeboatshop:['Rx_2_3+',65],
};

// Both longer parking bays and short taxi stands must leave room for a van.
export function nearLoadingBay(lane,x,z){
  const s=lane.dx?x:z;
  return Object.values(kerbs).some(([id,along])=>lane.id===id&&Math.abs(s-along)<5.25);
}
