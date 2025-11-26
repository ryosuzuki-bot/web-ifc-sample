import { useEffect, useRef } from "react";
import * as THREE from "three";
import { IFCLoader } from "web-ifc-three/IFCLoader";

import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

export default function App() {

  const containerRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    // カメラ情報設定
    const camera = new THREE.PerspectiveCamera(
      75,
      containerRef.current.clientWidth /
      containerRef.current.clientHeight,
      0.1,
      1000
    );
    camera.position.set(10, 10, 10);
    cameraRef.current = camera;

    // 描画情報設定
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(
      containerRef.current.clientWidth,
      containerRef.current.clientHeight
    );
    containerRef.current.appendChild(renderer.domElement);

    // カメラアングル調整
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true; // 慣性
    controls.dampingFactor = 0.1;
    controls.target.set(0, 0, 0);
    controlsRef.current = controls;

    // 照明
    const light = new THREE.DirectionalLight(0xffffff, 1);
    light.position.set(100, 100, 100);
    scene.add(light);

    // レンダリングループ
    const animate = () => {
      requestAnimationFrame(animate); // アニメーションフレーム実行要求
      controls.update(); // 毎フレーム更新
      renderer.render(scene, camera);
    };
    animate();

    return () => renderer.dispose();
  }, []);

  // IFC読み込み
  const onFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !sceneRef.current || !cameraRef) return;

    const url = URL.createObjectURL(file);

    const loader = new IFCLoader();
    loader.ifcManager.useWebWorkers(false);
    loader.ifcManager.setWasmPath("/wasm/");


    loader.load(url, (model) => {

      model.position.set(0, 0, 0);
      // ----------------------
      // ① バウンディングボックス取得
      // ----------------------
      const box = new THREE.Box3().setFromObject(model);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      box.getSize(size);
      box.getCenter(center);

      // ----------------------
      // ② モデルを原点へ移動（中心合わせ）
      // ----------------------
      model.position.x += (model.position.x - center.x);
      model.position.y += (model.position.y - center.y);
      model.position.z += (model.position.z - center.z);

      // ----------------------
      // ③ カメラ位置を自動調整
      // ----------------------
      const maxDim = Math.max(size.x, size.y, size.z);

      const fitDistance = maxDim * 2;

      cameraRef.current!.position.set(
        center.x + fitDistance,
        center.y + fitDistance,
        center.z + fitDistance
      );
      controlsRef.current!.target.copy(center);
      controlsRef.current!.update();

      sceneRef.current!.add(model);
    });
  };

  return (
    <>
      <div style={{ position: "absolute", zIndex: 10, padding: 8 }}>
        <input type="file" accept=".ifc" onChange={onFileChange} />
      </div>
      {/* ビューポートの親要素最大指定 */}
      <div ref={containerRef} style={{ width: "100vw", height: "100vh" }} />
    </>
  );
}
