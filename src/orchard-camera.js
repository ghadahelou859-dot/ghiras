// Pure geometry shared by the WebGL renderer and regression tests.
import * as T from "three";
export function careCameraFrame(camera,plant,kind){
 const tall=kind==="harvest"||kind==="rescue",height=tall?Math.max(1.2,plant.modelSize):1.18;
 const halfV=T.MathUtils.degToRad(camera.fov*.5),halfH=Math.atan(Math.tan(halfV)*camera.aspect);
 const aim=new T.Vector3(plant.x+.22,tall?height*.47:.47,plant.z+.10);
 const distance=Math.max(tall?2.1:1.7,(height*.58+.26)/Math.tan(halfV),(tall?Math.max(.95,height*.38):.81)/Math.tan(halfH));
 const to=aim.clone().add(new T.Vector3(plant.x<0?.70:-.70,.19,.90).normalize().multiplyScalar(distance));
 const end=camera.clone();end.position.copy(to);end.lookAt(aim);end.updateMatrixWorld(true);
 return {position:to,quaternion:end.quaternion.clone(),aim};
}
