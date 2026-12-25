// Values only the factory can give. Staff type them on the Manufacturer page; everything typed is printed on the sheet.
export const MAIN_FIELDS = Object.freeze([
  ['motorModel', 'Traction machine model'],
  ['motorPower', 'Motor power (kW)'],
  ['ratedCurrent', 'Rated current (A)'],
  ['supply', 'Main supply'],
  ['lightingPower', 'Lighting supply'],
  ['controller', 'Controller / drive'],
  ['ropes', 'Rope count / diameter'],
  ['sheave', 'Sheave diameter (mm)'],
  ['counterweight', 'Counterweight place (rear or side)'],
  ['carRail', 'Car guide rail'],
  ['counterweightRail', 'Counterweight guide rail'],
  ['carRG', 'Car rail gauge RG (mm)'],
  ['counterweightRG', 'CWT rail gauge RG (mm)'],
  ['r1', 'R1 machine reaction (kN)'],
  ['r2', 'R2 machine reaction (kN)'],
  ['r3', 'R3 buffer reaction (kN)'],
  ['r4', 'R4 buffer reaction (kN)'],
  ['openingWidth', 'Preserved entrance width (mm)'],
  ['openingHeight', 'Preserved entrance height (mm)'],
  ['landingSillDepth', 'Landing door zone depth (mm)'],
  ['sillGap', 'Gap between sills (mm)'],
  ['minimumFloorDistance', 'Minimum floor distance (mm)'],
  ['elevatorName', 'Elevator name'],
  ['contractNo', 'Contract number'],
  ['productNo', 'Factory product number'],
  ['beam', 'Beams / brackets / fixing'],
]);
// Offsets of the earlier fixed drawing. Saved links may hold them, so they are kept and printed, but no longer asked for.
export const OLDER_FIELDS = Object.freeze(`opening|Reserved opening W × H
beamTopOffset|Beam Top Offset
lightTopOffset|Light Top Offset
beamSpacing|Beam Spacing
lightingSpacing|Lighting Spacing
beamBottomOffset|Beam Bottom Offset
firstBeamOffset|First Beam Offset
lightBottomOffset|Light Bottom Offset
shaftPlanUpperLeft|Shaft Plan Upper Left
shaftPlanUpperRight|Shaft Plan Upper Right
counterweightRearOffset|Counterweight Rear Offset
counterweightHorizontalOffset|Counterweight Horizontal Offset
counterweightFrontOffset|Counterweight Front Offset
railLongitudinalOffset|Rail Longitudinal Offset
railBracketWidth|Rail Bracket Width
carRailOffsetLeft|Car Rail Offset Left
carRailOffsetRight|Car Rail Offset Right
sillReturn|Sill Return
carRearClearance|Car Rear Clearance
carFrontToBackOffset|Car Front To Back Offset
entranceOffset|Entrance Offset
entranceLeftReturn|Entrance Left Return
entranceRightReturn|Entrance Right Return
supportUpperLeft|Support Upper Left
supportUpperRight|Support Upper Right
supportRearOffset|Support Rear Offset
supportFirstOffset|Support First Offset
supportSecondOffset|Support Second Offset
supportLongitudinalOffset|Support Longitudinal Offset
supportMachineOffset|Support Machine Offset
lintelDepth|Lintel Depth
fireBoxOffset|Fire Box Offset
fireBoxHole|Fire Box Hole
fireBoxHeightDifference|Fire Box Height Difference
hallButtonHeight|Hall Button Height
glassHeadLeft|Glass Head Left
glassTopCentreLeft|Glass Top Centre Left
glassTopCentreRight|Glass Top Centre Right
glassHeadRight|Glass Head Right
glassHeightLeft|Glass Height Left
glassHeightRight|Glass Height Right
glassTotalHeight|Glass Total Height
glassBottomLeft|Glass Bottom Left
glassBottomRight|Glass Bottom Right
glassWidthLeft|Glass Width Left
glassWidthRight|Glass Width Right
isoDepthFirstOffset|Iso Depth First Offset
isoDepthSecondOffset|Iso Depth Second Offset
isoDepthThirdOffset|Iso Depth Third Offset
isoWidthFirstOffset|Iso Width First Offset
isoWidthSecondOffset|Iso Width Second Offset
isoWidthThirdOffset|Iso Width Third Offset
isoTopBeamDepth|Iso Top Beam Depth
isoLintelDepth|Iso Lintel Depth
isoHallButtonHeight|Iso Hall Button Height
isoFireBoxOffset|Iso Fire Box Offset
rearOffsetLeft|Rear Offset Left
rearOffsetRight|Rear Offset Right
counterweightRearClearance|Counterweight Rear Clearance
carSheaveOffset|Car Sheave Offset
openingJambLeft|Opening Jamb Left
openingJambRight|Opening Jamb Right
topWallThickness|Top Wall Thickness
rearRailOffset|Rear Rail Offset
frontRailOffset|Front Rail Offset
frontSillOffset|Front Sill Offset
carRailDepth|Car Rail Depth`.split('\n').map(line => { const [key, label] = line.split('|'); return [key, `${label} (mm)`]; }));
export const FACTORY_FIELDS = Object.freeze([...MAIN_FIELDS, ...OLDER_FIELDS]);
