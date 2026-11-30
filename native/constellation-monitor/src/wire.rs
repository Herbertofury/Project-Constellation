use serde_json::Value;
use std::{
    io::{self, Read, Write},
    sync::Arc,
};

// Below the browser's 1 MiB native-message limit, while allowing the complete
// bounded session/history snapshot including immutable incident identities.
pub const MAX_FRAME: usize = 1_000_000;

pub fn read_frame(reader: &mut impl Read) -> io::Result<Option<Value>> {
    let mut length = [0_u8; 4];
    loop {
        match reader.read(&mut length[..1]) {
            Ok(0) => return Ok(None),
            Ok(_) => break,
            Err(e) if e.kind() == io::ErrorKind::Interrupted => continue,
            Err(e) => return Err(e),
        }
    }
    reader.read_exact(&mut length[1..])?;
    let length = u32::from_ne_bytes(length) as usize;
    if length == 0 || length > MAX_FRAME {
        return Err(io::Error::new(
            io::ErrorKind::InvalidData,
            "invalid frame size",
        ));
    }
    let mut bytes = vec![0; length];
    reader.read_exact(&mut bytes)?;
    let message: Value = serde_json::from_slice(&bytes)
        .map_err(|_| io::Error::new(io::ErrorKind::InvalidData, "invalid JSON frame"))?;
    if !message.is_object() {
        return Err(io::Error::new(
            io::ErrorKind::InvalidData,
            "frame must be an object",
        ));
    }
    Ok(Some(message))
}

fn encoded_bytes(message: &Value) -> io::Result<Vec<u8>> {
    let mut bytes = Vec::with_capacity(128);
    bytes.extend_from_slice(&[0; 4]);
    serde_json::to_writer(&mut bytes, message)?;
    let length = bytes.len() - 4;
    if length == 0 || length > MAX_FRAME {
        return Err(io::Error::new(
            io::ErrorKind::InvalidData,
            "outgoing frame too large",
        ));
    }
    bytes[..4].copy_from_slice(&(length as u32).to_ne_bytes());
    Ok(bytes)
}

/// One immutable wire image can be queued for every browser without cloning
/// the JSON tree or serializing the same snapshot once per connection. Keep
/// the Vec behind Arc so sharing does not copy its potentially large buffer.
#[derive(Clone, Debug)]
pub(crate) struct SharedFrame(Arc<Vec<u8>>);

impl SharedFrame {
    pub(crate) fn new(message: &Value) -> io::Result<Self> {
        Ok(Self(Arc::new(encoded_bytes(message)?)))
    }

    pub(crate) fn write_to(&self, writer: &mut impl Write) -> io::Result<()> {
        writer.write_all(&self.0)?;
        writer.flush()
    }

    #[cfg(test)]
    pub(crate) fn value(&self) -> Value {
        read_frame(&mut self.0.as_slice()).unwrap().unwrap()
    }
}

pub fn write_frame(writer: &mut impl Write, message: &Value) -> io::Result<()> {
    // Header and body form one write. Partial writes still use write_all's
    // exact retry contract, and no bytes leave the process before validation.
    writer.write_all(&encoded_bytes(message)?)?;
    writer.flush()
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    use std::io::Cursor;

    struct Fragmented(Cursor<Vec<u8>>);
    impl Read for Fragmented {
        fn read(&mut self, bytes: &mut [u8]) -> io::Result<usize> {
            let count = bytes.len().min(2);
            self.0.read(&mut bytes[..count])
        }
    }

    #[test]
    fn partial_reads_unicode_and_multiple_messages() {
        let mut bytes = Vec::new();
        let message = json!({"id":"猫","v":1,"op":"snapshot"});
        write_frame(&mut bytes, &message).unwrap();
        write_frame(&mut bytes, &message).unwrap();
        let mut reader = Fragmented(Cursor::new(bytes));
        assert_eq!(read_frame(&mut reader).unwrap(), Some(message.clone()));
        assert_eq!(read_frame(&mut reader).unwrap(), Some(message));
        assert!(read_frame(&mut reader).unwrap().is_none());
    }

    #[test]
    fn rejects_oversize_truncated_and_non_object_frames() {
        assert!(read_frame(&mut Cursor::new(u32::MAX.to_ne_bytes())).is_err());
        assert!(read_frame(&mut Cursor::new(vec![1, 2])).is_err());
        assert!(
            read_frame(&mut Cursor::new(
                [2_u32.to_ne_bytes().as_slice(), b"[]"].concat()
            ))
            .is_err()
        );
        assert!(
            read_frame(&mut Cursor::new(
                [5_u32.to_ne_bytes().as_slice(), b"{}"].concat()
            ))
            .is_err()
        );
    }

    struct PartialWriter {
        bytes: Vec<u8>,
        interrupted: bool,
        flushes: usize,
    }

    impl Write for PartialWriter {
        fn write(&mut self, bytes: &[u8]) -> io::Result<usize> {
            if !self.interrupted {
                self.interrupted = true;
                return Err(io::ErrorKind::Interrupted.into());
            }
            let length = bytes.len().min(3);
            self.bytes.extend_from_slice(&bytes[..length]);
            Ok(length)
        }

        fn flush(&mut self) -> io::Result<()> {
            self.flushes += 1;
            Ok(())
        }
    }

    #[test]
    fn shared_frames_preserve_unicode_partial_writes_and_immutable_fanout() {
        let mut message = json!({"v":1,"kind":"snapshot","data":{"title":"猫 🛰","revision":7}});
        let first = SharedFrame::new(&message).unwrap();
        let second = first.clone();
        assert!(Arc::ptr_eq(&first.0, &second.0));
        message["data"]["revision"] = json!(8);
        for frame in [first, second] {
            let mut writer = PartialWriter {
                bytes: Vec::new(),
                interrupted: false,
                flushes: 0,
            };
            frame.write_to(&mut writer).unwrap();
            assert_eq!(writer.flushes, 1);
            let received = read_frame(&mut Cursor::new(writer.bytes)).unwrap().unwrap();
            assert_eq!(received["data"]["title"], "猫 🛰");
            assert_eq!(received["data"]["revision"], 7);
        }
    }

    #[test]
    fn frame_limit_excludes_header_and_rejects_before_writing() {
        let message = json!({"text":"x".repeat(MAX_FRAME - 11)});
        assert_eq!(serde_json::to_vec(&message).unwrap().len(), MAX_FRAME);
        let frame = SharedFrame::new(&message).unwrap();
        let mut bytes = Vec::new();
        frame.write_to(&mut bytes).unwrap();
        assert_eq!(bytes.len(), MAX_FRAME + 4);
        assert_eq!(read_frame(&mut Cursor::new(bytes)).unwrap(), Some(message));

        let oversized = json!({"text":"x".repeat(MAX_FRAME - 10)});
        let mut untouched = vec![42];
        assert_eq!(
            write_frame(&mut untouched, &oversized).unwrap_err().kind(),
            io::ErrorKind::InvalidData
        );
        assert_eq!(untouched, [42]);
        assert!(SharedFrame::new(&oversized).is_err());
    }
}
