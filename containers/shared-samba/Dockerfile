FROM ubuntu:24.04
RUN apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends samba smbclient && rm -rf /var/lib/apt/lists/*
RUN useradd -M -u 1500 -s /usr/sbin/nologin labshare
COPY smb.conf /etc/samba/smb.conf
COPY start.sh /usr/local/bin/start-samba
RUN sed -i 's/\r$//' /usr/local/bin/start-samba && chmod 755 /usr/local/bin/start-samba
EXPOSE 445
ENTRYPOINT ["/usr/local/bin/start-samba"]
