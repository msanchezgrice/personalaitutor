import assert from "node:assert/strict";
import {data, locate, titles} from "../jobs.mjs";

const origin=new URL(process.env.STUDIO_ORIGIN||"http://127.0.0.1:47833").origin;
const db=data("map");
for(const role of [...db.families,...Object.values(db.occupations),...db.interviews]){
  assert.ok(titles(role.titles[0]).length);
}
const areas=new Map(data("zip").map(([zip,,state])=>[state,zip]));
for(const [state,zip] of areas){
  if(["MH","FM","PW"].includes(state))continue;
  assert.equal(locate(state).abbr,state);
  assert.equal(locate(zip).abbr,state);
}
const searches=[
  ["Registered Nurse","Phoenix, AZ"],["Elementary School Teacher","Texas"],
  ["Administrative Assistant","Atlanta, GA"],["Cashier","10001"],
  ["Graphic Designer","California"],["Maintenance Technician","Detroit, MI"],
  ["Pharmacy Technician","98101"],["Sales Associate","Miami, FL"],
  ["Environmental Engineer",""],["Customer Service Representative","Denver, CO"],
  ["Sushi Chef","Hawaii"],["Warehouse Associate","Alaska"]
];
for(const [title,location] of searches){
  const response=await fetch(origin+"/api/jobs",{
    method:"POST",headers:{origin,"Content-Type":"application/json"},
    body:JSON.stringify({title,location,radius:25}),signal:AbortSignal.timeout(45000)
  });
  assert.equal(response.status,200,title);
  const {jobs}=await response.json();
  assert.ok(jobs.every(j=>j.url.startsWith("https://")&&(j.distance===null||j.distance<=25)));
  assert.ok(jobs.every(j=>!j.screen?.match&&!j.screen?.raise));
  console.log(JSON.stringify({title,location,count:jobs.length}));
}
