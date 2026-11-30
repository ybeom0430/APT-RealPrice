import kr.go.ads.client.*;
import java.util.*;

/** 행안부 주소 변동자료 받기: java JusoFetch <cntc_cd> <from YYYYMMDD|-> <to YYYYMMDD|-> <저장폴더>  (승인키는 환경변수 JUSO_KEY) */
public class JusoFetch {
  public static void main(String[] a) throws Exception {
    String key = System.getenv("JUSO_KEY");
    if (key == null || key.isEmpty()) { System.out.println("JUSO_KEY 없음"); System.exit(2); }
    String from = "-".equals(a[1]) ? null : a[1], to = "-".equals(a[2]) ? null : a[2];
    new java.io.File(a[3]).mkdirs();
    ADSReceiver ads = new ADSReceiver();
    ads.setFilePath(a[3]);
    ads.setCreateDateDirectory(ADSUtils.YYYYMMDD);
    ReceiveDatas rd = ads.receiveAddr(key, "D", a[0], "Y", from, to);
    System.out.println("result=" + rd.getResult() + " code=" + rd.getResCode());
    ArrayList list = rd.getReceiveDatas(ADSUtils.UPDATE_ASC);
    for (Object o : list) {
      ReceiveData r = (ReceiveData) o;
      System.out.println("FILE " + r.getFileName() + " date=" + r.getFileDate() + " made=" + r.getCreateDate()
          + " size=" + r.getFileSize() + " retry=" + r.getRetryYn() + " cntc=" + r.getCntcCode() + " res=" + r.getResCode());
    }
    if (rd.getResult() != 0) System.exit(1);
  }
}
