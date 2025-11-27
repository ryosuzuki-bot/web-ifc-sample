import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { IFCLoader } from "web-ifc-three/IFCLoader";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

// ビューア内での目標最大寸法
const TARGET_SIZE = 20; // 例えば 20m

export default function App() {

  // 参照保持hock
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const groundRef = useRef<THREE.Mesh | null>(null);
  const ifcLoaderRef = useRef<IFCLoader | null>(null);

  // 選択したモデルのExpressID, 要素名のstate管理
  const [selectedModelId, setSelectedModelId] = useState<number | null>(null);
  const [selectedModelName, setSelectedModelName] = useState<string | null>("");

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
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(
      containerRef.current.clientWidth,
      containerRef.current.clientHeight
    );
    renderer.setClearColor(0x000000, 0);  // 透明
    containerRef.current.appendChild(renderer.domElement);

    // カメラアングル調整
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true; // 慣性
    controls.dampingFactor = 0.1;
    controls.target.set(0, 0, 0);
    controlsRef.current = controls;

    // TODO: 必要な時に有効
    // 環境光（空 + 地面の反射光）
    // const ambientLight = new THREE.HemisphereLight(0xffffff, 0x888888, 0.9);
    // ambientLight.position.set(0, 50, 0);
    // scene.add(ambientLight);

    // メイン太陽光
    const light = new THREE.DirectionalLight(0xffffff, 1);
    light.position.set(100, 100, 100);
    light.castShadow = true;

    // TODO: 必要な時に有効
    // シャドウ品質（必要に応じて調整）
    // light.shadow.mapSize.width = 2048;
    // light.shadow.mapSize.height = 2048;
    // light.shadow.camera.near = 1;
    // light.shadow.camera.far = 500;
    // light.shadow.camera.left = -200;
    // light.shadow.camera.right = 200;
    // light.shadow.camera.top = 200;
    // light.shadow.camera.bottom = -200;
    scene.add(light);

    // TODO: 必要な時に有効
    // 補助光（反対側から弱めに照らす）
    // const backLight = new THREE.DirectionalLight(0xffffff, 0.3);
    // backLight.position.set(-50, 80, -40);
    // scene.add(backLight);

    // 地面
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(100, 100), // はみ出てしまうので100*100にサイズを設定
      new THREE.MeshStandardMaterial({ color: 0xeeeeee, side: THREE.DoubleSide })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = 0;
    ground.scale.set(0.25, 0.25, 0.25);  // 半分に縮小
    scene.add(ground)
    groundRef.current = ground;


    // --- Raycaster機能でクリックした要素取得 ---
    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2();

    const handleClick = async (event: MouseEvent) => {
      if (!sceneRef.current || !cameraRef.current || !ifcLoaderRef.current)
        return;

      const rect = renderer.domElement.getBoundingClientRect();
      mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(mouse, cameraRef.current);
      const intersections = raycaster.intersectObjects(
        sceneRef.current.children,
        true
      );

      if (intersections.length === 0) return;

      const face = intersections[0];
      const loader = ifcLoaderRef.current;
      // エラー認識されるが、ブラウザの検証ツールと値を確認したら取得できているのでこのまま実行
      const geometry = face.object.geometry as THREE.BufferGeometry;


      console.log("face.index: ", face.index!);
      console.log("face.faceIndex: ", face.faceIndex!);
      console.log("face.object.geometry ", geometry);

      try {
        // IFCloadした時に、modelidを取得済み
        // エラー認識されるが、ブラウザの検証ツールと値を確認したら取得できているのでこのまま実行
        const modelID = face.object.modelID as number;
        // faceIndexを使用, 第一引数はgeometryを使う必要がある
        const expressID = loader.ifcManager.getExpressId(geometry, face.faceIndex!);

        const props = await loader.ifcManager.getItemProperties(
          modelID,
          expressID,
          true
        );
        // React Stateに値をセット
        // IFCプロパティの "Name" の値を取得し、Stateにセット
        // props.Nameが存在し、かつvalueプロパティがあればそれを使う
        setSelectedModelId(expressID);
        setSelectedModelName(props?.Name?.value || "(no name)");
        console.log("ExpressID:", expressID);
        console.log("Properties:", props);
      } catch (err) {
        console.warn("Cannot get IFC properties:", err);
        setSelectedModelId(null);
        setSelectedModelName("(error)");
      }
    };

    renderer.domElement.addEventListener("click", handleClick);

    // レンダリングループ
    const animate = () => {
      requestAnimationFrame(animate); // アニメーションフレーム実行要求
      controls.update(); // 毎フレーム更新
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      // イベントリスナー、描画情報のクリーンアップ
      renderer.domElement.removeEventListener("click", handleClick); // 追加
      renderer.dispose();
    }
  }, []);

  // IFC読み込み
  const onFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !sceneRef.current || !cameraRef.current) return;

    const url = URL.createObjectURL(file);

    const loader = new IFCLoader();

    loader.ifcManager.setWasmPath("/wasm/");
    loader.ifcManager.useWebWorkers(false);

    // loaderインスタンスをrefに保持
    ifcLoaderRef.current = loader;

    loader.load(url, (model) => {
      model.position.set(0, 0, 0);
      // ----------------------
      // バウンディングボックス取得
      // ----------------------
      const box = new THREE.Box3().setFromObject(model);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());

      box.getSize(size);
      box.getCenter(center);

      // ----------------------
      // モデルを原点へ移動（現在の中心 → (0,0,0) に移動する）
      // ----------------------
      model.position.x -= center.x;
      model.position.y -= center.y;
      model.position.z -= center.z;

      // ----------------------
      // カメラ位置を自動調整
      // ----------------------
      if (groundRef.current) {
        const modelBottomY = -size.y / 2;  // 中心→底までの距離
        groundRef.current.position.y = modelBottomY - 0.01; // 少し下に配置
      }

      // ----------------------
      // カメラ位置を自動調整
      // ----------------------
      // IFCの最大寸法(最大寸法を一定にしてスケールする)
      const maxDim = Math.max(size.x, size.y, size.z);
      const scaleFactor = TARGET_SIZE / maxDim;
      model.scale.set(scaleFactor, scaleFactor, scaleFactor)

      const fitDistance = maxDim * 2;
      cameraRef.current!.position.set(
        fitDistance,
        fitDistance,
        fitDistance
      );
      controlsRef.current!.target.set(0, 0, 0);
      controlsRef.current!.update();


      sceneRef.current!.add(model);
    });
  };

  return (
    <>
      <div style={{ position: "absolute", zIndex: 10, padding: 8 }}>
        {/* IFCファイル選択ボタン */}
        <input type="file" accept=".ifc" onChange={onFileChange} />
        {/* 選択された情報を表示 */}
        <div>Selected ID: {selectedModelId !== null ? selectedModelId : 'None'}</div>
        <div>Selected Name: {selectedModelName}</div>
      </div>
      {/* ビューポートの親要素最大指定 */}
      <div ref={containerRef} style={{ width: "100vw", height: "100vh" }} />
    </>
  );
}
