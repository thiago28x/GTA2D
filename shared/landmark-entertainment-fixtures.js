// Pure furniture metadata for the Matinee and Split Decision public interiors.
// Local +Z is the customer/front face; dimensions are physical metres.
const prop=(label,category,w,d,h,extra={})=>Object.freeze({label,category,w,d,h,solid:true,...extra});
const decor={solid:false};
const lamp=(y,radius,color,strength)=>({y,radius,color,strength});
export const ENTERTAINMENT_FIXTURES=Object.freeze({
  cinemaSeat:prop("Velvet fold-down cinema seat","Entertainment",.83,.91,1.02),
  cinemaScreen:prop("Cinema projection screen and drapery","Entertainment",14.4,.66,5.22),
  cinemaTicketDesk:prop("Art Deco ticket and box-office desk","Entertainment",3.36,.81,1.25),
  cinemaConcession:prop("Deco concession display counter","Entertainment",5.04,.99,1.19),
  cinemaPopcorn:prop("Glass popcorn warmer and scoop","Entertainment",.91,.58,1.10),
  cinemaSodaStation:prop("Concession soda and cup dispenser","Entertainment",1.08,.58,.79),
  cinemaPosterCase:prop("Backlit cinema one-sheet case","Entertainment",1.16,.12,1.68,{...decor,light:lamp(.75,1.5,"#f7b979",.42)}),
  cinemaProjector:prop("Cinema projector and reel console","Entertainment",1.40,.72,1.72),
  cinemaPortal:prop("Brass Art Deco auditorium portal","Entertainment",2.14,.22,2.74,decor),
  cinemaAisleLamp:prop("Low brass cinema aisle light","Entertainment",.29,.17,.43,{...decor,light:lamp(.25,1.7,"#ffb66e",.7)}),
  cinemaScallopSconce:prop("Scalloped Deco wall sconce","Entertainment",.52,.24,.63,{...decor,light:lamp(.36,2.8,"#ffcc8f",.91)}),
  bowLane:prop("Full bowling lane with gutters and pin deck","Entertainment",1.58,17.20,1.34),
  bowReturn:prop("Bowling ball return with ball rest","Entertainment",.69,1.40,.76),
  bowConsole:prop("Retro bowling score terminal","Entertainment",.72,.48,1.04),
  bowScoreboard:prop("Hanging bowling scoreboard pair","Entertainment",2.89,.17,.76,decor),
  bowBallRack:prop("Bowling ball rack","Entertainment",1.42,.54,.94),
  bowShoeDesk:prop("Bowling shoe rental and check-in desk","Entertainment",3.6,.77,1.17),
  bowShoeWall:prop("Wall rack of rental bowling shoes","Entertainment",3.26,.36,1.88),
  // The reusable arcade cabinet (shared/arcade-cabinets.js): same furniture
  // in the bowling alley, the neon bar and the catalog. bowArcade is the
  // legacy bowling-era id, kept so saved placements still resolve.
  arcadeCabinet:prop("Pixel arcade upright cabinet","Entertainment",.78,.75,1.77),
  bowArcade:prop("Pixel arcade upright cabinet","Entertainment",.78,.75,1.77,{catalogHidden:true}),
  bowDinerBooth:prop("Retro two-sided diner booth","Entertainment",1.34,1.92,1.02),
  bowDinerCounter:prop("Googie diner snack counter","Entertainment",4.45,.84,1.12),
  bowTrophyCase:prop("Bowling trophies and memorabilia case","Entertainment",1.46,.39,1.63),
  bowPendant:prop("Googie bowling saucer pendant","Entertainment",.76,.76,.41,{...decor,light:lamp(.13,3.4,"#f7d19c",1.03)}),
  bowWallStar:prop("Retro illuminated starburst","Entertainment",.64,.15,.49,{...decor,light:lamp(.25,1.75,"#90e9db",.65)}),
});
