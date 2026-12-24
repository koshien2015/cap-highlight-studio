import { useCallback, useState, type ReactNode } from "react";
import styles from "./Stage.module.css";

/** 1920x1080 の部品を、表示の幅に合わせて縮めて重ねる */
export const Stage = ({ video, children }: { video: ReactNode; children?: ReactNode }) => {
  const [scale, setScale] = useState(0);
  const ref = useCallback((element: HTMLDivElement | null) => {
    if (!element || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) =>
      setScale((entry?.contentRect.width ?? 0) / 1920),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return (
    <div className={styles.stage} ref={ref}>
      {video}
      <div className={styles.overlay} style={{ transform: `scale(${scale})` }}>
        {children}
      </div>
    </div>
  );
};
